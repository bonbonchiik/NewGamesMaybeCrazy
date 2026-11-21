import * as THREE from 'three';

const TEX_CACHE = new Map();

function makeTex(key, draw, size = 128) {
  if (TEX_CACHE.has(key)) return TEX_CACHE.get(key);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  TEX_CACHE.set(key, tex);
  return tex;
}

function paintMetal(ctx, size, c1, c2) {
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.05})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2 + Math.random() * 10, 1);
  }
}

function paintPaint(ctx, size, color, accent) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  const g = ctx.createRadialGradient(size * 0.3, size * 0.25, 4, size * 0.3, size * 0.25, size * 0.7);
  g.addColorStop(0, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, size - 16, size - 16);
  ctx.fillStyle = accent;
  for (let i = 0; i < 5; i++) ctx.fillRect(12 + i * 22, size - 28, 14, 8);
}

function paintWood(ctx, size) {
  ctx.fillStyle = '#8b5a2b';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 18; i++) {
    ctx.strokeStyle = `rgba(60,30,10,${0.15 + Math.random() * 0.25})`;
    ctx.beginPath();
    ctx.moveTo(0, i * 8 + Math.random() * 4);
    ctx.bezierCurveTo(size * 0.3, i * 8 + 6, size * 0.7, i * 8 - 4, size, i * 8 + 2);
    ctx.stroke();
  }
}

function mat(map, color = 0xffffff, opts = {}) {
  return new THREE.MeshStandardMaterial({
    map,
    color,
    roughness: opts.roughness ?? 0.55,
    metalness: opts.metalness ?? 0.12,
    flatShading: opts.flatShading ?? true,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
}

function markWashable(mesh, seed) {
  mesh.userData.washable = true;
  mesh.userData.dirtSeed = seed;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addBox(parent, w, h, d, material, x, y, z, seed, rotY = 0, washable = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (washable) markWashable(mesh, seed);
  parent.add(mesh);
  return mesh;
}

function addCyl(parent, rTop, rBot, h, material, x, y, z, seed, rotX = 0, rotZ = 0, washable = true) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 10), material);
  mesh.position.set(x, y, z);
  mesh.rotation.x = rotX;
  mesh.rotation.z = rotZ;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (washable) markWashable(mesh, seed);
  parent.add(mesh);
  return mesh;
}

function addShadowDisc(parent, radius = 1.6) {
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false })
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.03;
  disc.raycast = () => {};
  parent.add(disc);
  return disc;
}

function headlight(parent, x, y, z, color = 0xfff2c8) {
  const m = mat(null, color, { emissive: color, emissiveIntensity: 0.55, roughness: 0.3, metalness: 0.2, flatShading: true });
  m.map = null;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.08), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function wheel(parent, x, y, z, scale, seed) {
  const rubber = mat(makeTex('rubber', (ctx, s) => {
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#333';
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.arc(s / 2, s / 2, 10 + i * 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }), 0xffffff, { roughness: 0.9, metalness: 0.05 });
  const rim = mat(makeTex('rim', (ctx, s) => paintMetal(ctx, s, '#d9dee5', '#8d97a5')), 0xffffff, {
    roughness: 0.35,
    metalness: 0.7,
  });
  const tire = addCyl(parent, 0.38 * scale, 0.38 * scale, 0.22 * scale, rubber, x, y, z, seed, 0, Math.PI / 2, false);
  addCyl(parent, 0.18 * scale, 0.18 * scale, 0.24 * scale, rim, x, y, z, seed + 1, 0, Math.PI / 2, false);
  return tire;
}

function finishRoot(root, shadowR = 1.7) {
  addShadowDisc(root, shadowR);
  root.userData.groundY = 0;
  root.userData.bob = 0.012 + Math.random() * 0.01;
  root.userData.bobPhase = Math.random() * Math.PI * 2;
  return root;
}

/** 16 wash targets across unlock tiers (minLevel). */
export const OBJECT_DEFS = [
  { id: 'suv', name: 'Грязный внедорожник', rewardPerPercent: 1.2, minLevel: 1, tier: 1 },
  { id: 'tractor', name: 'Старый трактор', rewardPerPercent: 1.35, minLevel: 1, tier: 1 },
  { id: 'heli', name: 'Вертолёт', rewardPerPercent: 1.5, minLevel: 1, tier: 1 },
  { id: 'boat', name: 'Катер', rewardPerPercent: 1.4, minLevel: 1, tier: 1 },
  { id: 'kiosk', name: 'Киоск с бургерами', rewardPerPercent: 1.6, minLevel: 1, tier: 1 },
  { id: 'moto', name: 'Мотоцикл', rewardPerPercent: 1.45, minLevel: 2, tier: 2 },
  { id: 'van', name: 'Фургон доставки', rewardPerPercent: 1.55, minLevel: 2, tier: 2 },
  { id: 'bike', name: 'Горный велик', rewardPerPercent: 1.3, minLevel: 2, tier: 2 },
  { id: 'bus', name: 'Городской автобус', rewardPerPercent: 1.7, minLevel: 3, tier: 2 },
  { id: 'plane', name: 'Лёгкий самолёт', rewardPerPercent: 1.8, minLevel: 3, tier: 3 },
  { id: 'foodtruck', name: 'Фудтрак', rewardPerPercent: 1.75, minLevel: 4, tier: 3 },
  { id: 'ambulance', name: 'Скорая помощь', rewardPerPercent: 1.85, minLevel: 4, tier: 3 },
  { id: 'yacht', name: 'Яхта', rewardPerPercent: 2.0, minLevel: 5, tier: 3 },
  { id: 'tank', name: 'Выставочный танк', rewardPerPercent: 2.1, minLevel: 6, tier: 4 },
  { id: 'garbage', name: 'Мусоровоз', rewardPerPercent: 1.9, minLevel: 6, tier: 4 },
  { id: 'rocket', name: 'Редкий шаттл', rewardPerPercent: 2.4, minLevel: 7, tier: 4, rare: true },
];

export function unlockedObjects(level) {
  return OBJECT_DEFS.filter((d) => (d.minLevel || 1) <= level);
}

export function createWashObject(id) {
  switch (id) {
    case 'suv': return createSUV();
    case 'tractor': return createTractor();
    case 'heli': return createHelicopter();
    case 'boat': return createBoat();
    case 'kiosk': return createKiosk();
    case 'moto': return createMoto();
    case 'van': return createVan();
    case 'bike': return createBike();
    case 'bus': return createBus();
    case 'plane': return createPlane();
    case 'foodtruck': return createFoodTruck();
    case 'ambulance': return createAmbulance();
    case 'yacht': return createYacht();
    case 'tank': return createTank();
    case 'garbage': return createGarbage();
    case 'rocket': return createRocket();
    default: return createSUV();
  }
}

function createSUV() {
  const root = new THREE.Group();
  root.name = 'suv';
  const body = mat(makeTex('suv-body', (ctx, s) => paintPaint(ctx, s, '#2f6fed', '#b8d4ff')), 0xffffff, { roughness: 0.4, metalness: 0.25 });
  const dark = mat(makeTex('suv-dark', (ctx, s) => paintPaint(ctx, s, '#1d2430', '#5b677a')), 0xffffff, { roughness: 0.7 });
  const glass = mat(makeTex('glass', (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, s, s);
    g.addColorStop(0, '#cfefff');
    g.addColorStop(1, '#6aa7c8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }), 0xffffff, { roughness: 0.15, metalness: 0.4 });

  addBox(root, 2.4, 0.7, 1.3, body, 0, 0.75, 0, 11);
  addBox(root, 1.4, 0.55, 1.22, body, -0.15, 1.25, 0, 12);
  addBox(root, 1.15, 0.4, 1.18, glass, -0.1, 1.28, 0, 13);
  addBox(root, 2.45, 0.12, 1.36, dark, 0, 0.42, 0, 14, 0, false);
  addBox(root, 0.35, 0.18, 1.28, dark, 1.15, 0.95, 0, 15, 0, false);
  addBox(root, 0.55, 0.08, 1.4, dark, 0.2, 1.55, 0, 18, 0, false); // roof rails
  addBox(root, 0.25, 0.2, 0.35, dark, -1.15, 0.7, 0, 19, 0, false); // spare hint
  headlight(root, 1.15, 0.78, 0.45);
  headlight(root, 1.15, 0.78, -0.45);
  wheel(root, 0.75, 0.38, 0.72, 1, 21);
  wheel(root, 0.75, 0.38, -0.72, 1, 22);
  wheel(root, -0.75, 0.38, 0.72, 1, 23);
  wheel(root, -0.75, 0.38, -0.72, 1, 24);
  return finishRoot(root, 1.8);
}

function createTractor() {
  const root = new THREE.Group();
  root.name = 'tractor';
  const green = mat(makeTex('tractor-g', (ctx, s) => paintPaint(ctx, s, '#3f8f2e', '#d7f7a8')), 0xffffff, { roughness: 0.55 });
  const yellow = mat(makeTex('tractor-y', (ctx, s) => paintPaint(ctx, s, '#e2b03a', '#fff3b0')), 0xffffff, { roughness: 0.5 });
  const metal = mat(makeTex('tractor-m', (ctx, s) => paintMetal(ctx, s, '#b9c0c8', '#6d757f')), 0xffffff, { roughness: 0.35, metalness: 0.75 });
  const black = mat(makeTex('tractor-b', (ctx, s) => paintPaint(ctx, s, '#222', '#555')), 0xffffff, { roughness: 0.85 });
  addBox(root, 1.6, 0.7, 1.1, green, 0.1, 0.95, 0, 31);
  addBox(root, 0.9, 0.85, 1.0, green, -0.55, 1.55, 0, 32);
  addBox(root, 0.7, 0.55, 0.9, yellow, -0.55, 1.6, 0, 33);
  addBox(root, 0.7, 0.25, 1.15, metal, 0.85, 0.7, 0, 34);
  addCyl(root, 0.18, 0.18, 0.9, metal, 0.9, 1.15, 0, 35, 0, Math.PI / 2, false);
  addCyl(root, 0.08, 0.1, 0.45, black, -0.55, 2.1, 0, 41, 0, 0, false); // exhaust
  headlight(root, 0.95, 0.95, 0.4, 0xffe08a);
  headlight(root, 0.95, 0.95, -0.4, 0xffe08a);
  wheel(root, -0.55, 0.7, 0.7, 1.7, 36);
  wheel(root, -0.55, 0.7, -0.7, 1.7, 37);
  wheel(root, 0.75, 0.4, 0.55, 0.9, 38);
  wheel(root, 0.75, 0.4, -0.55, 0.9, 39);
  addBox(root, 0.5, 0.15, 0.9, black, 1.15, 0.55, 0, 40, 0, false);
  return finishRoot(root, 1.9);
}

function createHelicopter() {
  const root = new THREE.Group();
  root.name = 'heli';
  const white = mat(makeTex('heli-w', (ctx, s) => paintPaint(ctx, s, '#f2f5f8', '#9bb4c8')), 0xffffff, { roughness: 0.4, metalness: 0.3 });
  const orange = mat(makeTex('heli-o', (ctx, s) => paintPaint(ctx, s, '#ff7a18', '#ffd0a8')), 0xffffff, { roughness: 0.45 });
  const glass = mat(makeTex('heli-g', (ctx, s) => {
    ctx.fillStyle = '#8fd6ff';
    ctx.fillRect(0, 0, s, s);
  }), 0xffffff, { roughness: 0.2, metalness: 0.5 });
  const dark = mat(makeTex('heli-d', (ctx, s) => paintMetal(ctx, s, '#444', '#222')), 0xffffff, { metalness: 0.6, roughness: 0.4 });
  addBox(root, 2.2, 0.7, 0.9, white, 0, 1.1, 0, 51);
  addBox(root, 0.85, 0.55, 0.85, glass, 0.85, 1.2, 0, 52);
  addBox(root, 1.4, 0.25, 0.35, white, -1.5, 1.25, 0, 53);
  addBox(root, 0.2, 0.35, 0.55, orange, -2.1, 1.35, 0, 54);
  addCyl(root, 0.08, 0.08, 0.45, dark, 0, 1.55, 0, 55, 0, 0, false);
  const rotor = new THREE.Group();
  rotor.position.set(0, 1.78, 0);
  root.add(rotor);
  addBox(rotor, 3.2, 0.06, 0.18, dark, 0, 0, 0, 56, 0, false);
  addBox(rotor, 0.18, 0.06, 3.2, dark, 0, 0, 0, 57, 0, false);
  root.userData.rotor = rotor;
  const tailRotor = new THREE.Group();
  tailRotor.position.set(-2.15, 1.4, 0.28);
  root.add(tailRotor);
  addBox(tailRotor, 0.06, 0.55, 0.08, dark, 0, 0, 0, 64, 0, false);
  root.userData.tailRotor = tailRotor;
  addBox(root, 0.12, 0.55, 0.12, dark, 0.5, 0.55, 0.45, 58, 0, false);
  addBox(root, 0.12, 0.55, 0.12, dark, 0.5, 0.55, -0.45, 59, 0, false);
  addBox(root, 0.12, 0.55, 0.12, dark, -0.6, 0.55, 0.45, 60, 0, false);
  addBox(root, 0.12, 0.55, 0.12, dark, -0.6, 0.55, -0.45, 61, 0, false);
  addBox(root, 1.6, 0.08, 0.16, dark, 0, 0.28, 0.5, 62, 0, false);
  addBox(root, 1.6, 0.08, 0.16, dark, 0, 0.28, -0.5, 63, 0, false);
  return finishRoot(root, 1.7);
}

function createBoat() {
  const root = new THREE.Group();
  root.name = 'boat';
  const hull = mat(makeTex('boat-h', (ctx, s) => paintPaint(ctx, s, '#f4f7fb', '#8ec3e6')), 0xffffff, { roughness: 0.35, metalness: 0.2 });
  const stripe = mat(makeTex('boat-s', (ctx, s) => paintPaint(ctx, s, '#e23d3d', '#ffb3b3')), 0xffffff);
  const cabin = mat(makeTex('boat-c', (ctx, s) => paintPaint(ctx, s, '#2f8cff', '#b6dcff')), 0xffffff, { metalness: 0.25 });
  const wood = mat(makeTex('boat-w', (ctx, s) => paintWood(ctx, s)), 0xffffff, { roughness: 0.8 });
  addBox(root, 3.0, 0.45, 1.15, hull, 0, 0.45, 0, 71);
  addBox(root, 2.5, 0.25, 1.0, hull, 0.1, 0.75, 0, 72);
  addBox(root, 2.9, 0.12, 0.18, stripe, 0, 0.55, 0.52, 73);
  addBox(root, 2.9, 0.12, 0.18, stripe, 0, 0.55, -0.52, 74);
  addBox(root, 0.9, 0.55, 0.85, cabin, -0.2, 1.1, 0, 75);
  addBox(root, 0.55, 0.35, 0.75, wood, 0.85, 0.95, 0, 76, 0, false);
  addCyl(root, 0.12, 0.16, 0.35, hull, 1.35, 0.55, 0, 77, 0, 0, false);
  addBox(root, 0.08, 0.55, 0.08, wood, -0.7, 1.35, 0.35, 78, 0, false);
  root.userData.bob = 0.03;
  return finishRoot(root, 2.0);
}

function createKiosk() {
  const root = new THREE.Group();
  root.name = 'kiosk';
  const red = mat(makeTex('kiosk-r', (ctx, s) => paintPaint(ctx, s, '#d64545', '#ffb4b4')), 0xffffff);
  const cream = mat(makeTex('kiosk-c', (ctx, s) => paintPaint(ctx, s, '#f3e2c4', '#c9a87a')), 0xffffff, { roughness: 0.7 });
  const sign = mat(makeTex('kiosk-sign', (ctx, s) => {
    ctx.fillStyle = '#fff4d6';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#d64545';
    ctx.fillRect(8, 18, s - 16, 40);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BURGER', s / 2, 46);
  }), 0xffffff, { roughness: 0.55 });
  const metal = mat(makeTex('kiosk-m', (ctx, s) => paintMetal(ctx, s, '#dfe6ee', '#8e99a6')), 0xffffff, { metalness: 0.65, roughness: 0.3 });
  addBox(root, 2.2, 1.6, 1.4, cream, 0, 0.9, 0, 81);
  addBox(root, 2.35, 0.25, 1.55, red, 0, 1.8, 0, 82);
  addBox(root, 1.5, 0.7, 0.08, sign, 0, 1.25, 0.72, 83);
  addBox(root, 1.2, 0.08, 0.7, metal, 0, 0.95, 0.55, 84, 0, false);
  addBox(root, 0.35, 0.7, 0.08, metal, -0.7, 1.05, 0.72, 85, 0, false);
  addBox(root, 0.35, 0.7, 0.08, metal, 0.7, 1.05, 0.72, 86, 0, false);
  addCyl(root, 0.05, 0.05, 1.1, metal, -1.0, 1.4, -0.5, 87, 0, 0, false);
  addCyl(root, 0.05, 0.05, 1.1, metal, 1.0, 1.4, -0.5, 88, 0, 0, false);
  addBox(root, 2.2, 0.08, 0.5, red, 0, 1.95, -0.2, 89, 0, false);
  const awning = addBox(root, 2.3, 0.06, 0.55, red, 0, 1.55, 0.85, 90, 0, false);
  awning.rotation.x = -0.25;
  return finishRoot(root, 1.8);
}

function createMoto() {
  const root = new THREE.Group();
  root.name = 'moto';
  const red = mat(makeTex('moto-r', (ctx, s) => paintPaint(ctx, s, '#c62828', '#ff8a80')), 0xffffff, { metalness: 0.25 });
  const dark = mat(makeTex('moto-d', (ctx, s) => paintPaint(ctx, s, '#222', '#555')), 0xffffff, { roughness: 0.8 });
  const metal = mat(makeTex('moto-m', (ctx, s) => paintMetal(ctx, s, '#cfd8dc', '#78909c')), 0xffffff, { metalness: 0.7, roughness: 0.35 });
  addBox(root, 1.4, 0.28, 0.45, red, 0, 0.7, 0, 101);
  addBox(root, 0.45, 0.35, 0.4, dark, -0.35, 0.95, 0, 102);
  addBox(root, 0.35, 0.2, 0.5, red, 0.45, 0.85, 0, 103);
  addCyl(root, 0.05, 0.05, 0.7, metal, 0.55, 1.05, 0, 104, 0, 0.4, false);
  addBox(root, 0.45, 0.06, 0.08, metal, 0.55, 1.35, 0, 105, 0, false);
  headlight(root, 0.75, 0.85, 0, 0xfff8e1);
  wheel(root, 0.55, 0.35, 0, 0.75, 106);
  wheel(root, -0.55, 0.35, 0, 0.75, 107);
  return finishRoot(root, 1.2);
}

function createVan() {
  const root = new THREE.Group();
  root.name = 'van';
  const white = mat(makeTex('van-w', (ctx, s) => paintPaint(ctx, s, '#eceff1', '#90a4ae')), 0xffffff);
  const blue = mat(makeTex('van-b', (ctx, s) => paintPaint(ctx, s, '#1565c0', '#90caf9')), 0xffffff);
  const dark = mat(makeTex('van-d', (ctx, s) => paintPaint(ctx, s, '#263238', '#546e7a')), 0xffffff);
  addBox(root, 2.6, 1.35, 1.35, white, -0.1, 1.05, 0, 111);
  addBox(root, 0.9, 0.7, 1.3, blue, 1.0, 1.0, 0, 112);
  addBox(root, 0.7, 0.4, 1.2, dark, 1.0, 1.15, 0, 113);
  addBox(root, 0.08, 0.7, 1.0, blue, -0.9, 1.15, 0.68, 114, 0, false);
  headlight(root, 1.4, 0.75, 0.45);
  headlight(root, 1.4, 0.75, -0.45);
  wheel(root, 0.85, 0.35, 0.72, 0.95, 115);
  wheel(root, 0.85, 0.35, -0.72, 0.95, 116);
  wheel(root, -0.85, 0.35, 0.72, 0.95, 117);
  wheel(root, -0.85, 0.35, -0.72, 0.95, 118);
  return finishRoot(root, 1.9);
}

function createBike() {
  const root = new THREE.Group();
  root.name = 'bike';
  const green = mat(makeTex('bike-g', (ctx, s) => paintPaint(ctx, s, '#2e7d32', '#a5d6a7')), 0xffffff);
  const metal = mat(makeTex('bike-m', (ctx, s) => paintMetal(ctx, s, '#cfd8dc', '#607d8b')), 0xffffff, { metalness: 0.65 });
  addCyl(root, 0.04, 0.04, 1.1, metal, 0, 0.7, 0, 121, 0, 0.55, false);
  addCyl(root, 0.04, 0.04, 0.8, metal, 0.15, 0.85, 0, 122, 0, -0.5, false);
  addBox(root, 0.55, 0.08, 0.12, green, 0, 1.05, 0, 123);
  addBox(root, 0.35, 0.06, 0.08, metal, 0.35, 1.25, 0, 124, 0, false);
  addBox(root, 0.2, 0.08, 0.28, green, -0.35, 0.95, 0, 125, 0, false);
  wheel(root, 0.5, 0.35, 0, 0.7, 126);
  wheel(root, -0.5, 0.35, 0, 0.7, 127);
  return finishRoot(root, 1.0);
}

function createBus() {
  const root = new THREE.Group();
  root.name = 'bus';
  const yellow = mat(makeTex('bus-y', (ctx, s) => paintPaint(ctx, s, '#f9a825', '#ffe082')), 0xffffff);
  const dark = mat(makeTex('bus-d', (ctx, s) => paintPaint(ctx, s, '#37474f', '#78909c')), 0xffffff);
  addBox(root, 3.4, 1.5, 1.4, yellow, 0, 1.1, 0, 131);
  addBox(root, 2.8, 0.45, 1.3, dark, 0.1, 1.45, 0, 132);
  addBox(root, 0.15, 0.9, 1.35, dark, 1.65, 1.0, 0, 133, 0, false);
  for (let i = 0; i < 4; i++) addBox(root, 0.35, 0.35, 0.05, dark, -1.1 + i * 0.55, 1.35, 0.72, 134 + i, 0, false);
  headlight(root, 1.65, 0.7, 0.45);
  headlight(root, 1.65, 0.7, -0.45);
  wheel(root, 1.0, 0.38, 0.75, 1.05, 140);
  wheel(root, 1.0, 0.38, -0.75, 1.05, 141);
  wheel(root, -1.0, 0.38, 0.75, 1.05, 142);
  wheel(root, -1.0, 0.38, -0.75, 1.05, 143);
  return finishRoot(root, 2.2);
}

function createPlane() {
  const root = new THREE.Group();
  root.name = 'plane';
  const white = mat(makeTex('plane-w', (ctx, s) => paintPaint(ctx, s, '#fafafa', '#b0bec5')), 0xffffff, { metalness: 0.25 });
  const blue = mat(makeTex('plane-b', (ctx, s) => paintPaint(ctx, s, '#0277bd', '#81d4fa')), 0xffffff);
  const dark = mat(makeTex('plane-d', (ctx, s) => paintMetal(ctx, s, '#455a64', '#263238')), 0xffffff, { metalness: 0.5 });
  addCyl(root, 0.28, 0.38, 2.4, white, 0, 0.9, 0, 151, 0, Math.PI / 2);
  addBox(root, 2.8, 0.08, 0.55, white, 0, 0.95, 0, 152);
  addBox(root, 0.7, 0.55, 0.08, white, -1.1, 1.2, 0, 153);
  addBox(root, 0.45, 0.35, 0.45, blue, 0.7, 1.05, 0, 154);
  const prop = new THREE.Group();
  prop.position.set(1.25, 0.9, 0);
  root.add(prop);
  addBox(prop, 0.08, 0.9, 0.12, dark, 0, 0, 0, 155, 0, false);
  root.userData.rotor = prop;
  wheel(root, 0.2, 0.28, 0.45, 0.55, 156);
  wheel(root, 0.2, 0.28, -0.45, 0.55, 157);
  wheel(root, -0.9, 0.28, 0, 0.45, 158);
  return finishRoot(root, 2.0);
}

function createFoodTruck() {
  const root = new THREE.Group();
  root.name = 'foodtruck';
  const teal = mat(makeTex('ft-t', (ctx, s) => paintPaint(ctx, s, '#00897b', '#80cbc4')), 0xffffff);
  const cream = mat(makeTex('ft-c', (ctx, s) => paintPaint(ctx, s, '#fff8e1', '#ffe082')), 0xffffff);
  const dark = mat(makeTex('ft-d', (ctx, s) => paintPaint(ctx, s, '#37474f', '#90a4ae')), 0xffffff);
  addBox(root, 2.5, 1.4, 1.35, teal, 0, 1.05, 0, 161);
  addBox(root, 0.85, 0.7, 1.3, cream, 1.0, 0.95, 0, 162);
  addBox(root, 1.2, 0.55, 0.08, cream, -0.2, 1.2, 0.7, 163);
  addBox(root, 1.0, 0.08, 0.45, dark, -0.2, 0.95, 0.55, 164, 0, false);
  addBox(root, 2.55, 0.12, 1.4, dark, 0, 1.75, 0, 165, 0, false);
  headlight(root, 1.3, 0.7, 0.45);
  headlight(root, 1.3, 0.7, -0.45);
  wheel(root, 0.8, 0.35, 0.72, 0.95, 166);
  wheel(root, 0.8, 0.35, -0.72, 0.95, 167);
  wheel(root, -0.8, 0.35, 0.72, 0.95, 168);
  wheel(root, -0.8, 0.35, -0.72, 0.95, 169);
  return finishRoot(root, 1.9);
}

function createAmbulance() {
  const root = new THREE.Group();
  root.name = 'ambulance';
  const white = mat(makeTex('amb-w', (ctx, s) => paintPaint(ctx, s, '#fafafa', '#cfd8dc')), 0xffffff);
  const red = mat(makeTex('amb-r', (ctx, s) => paintPaint(ctx, s, '#e53935', '#ffcdd2')), 0xffffff, { emissive: 0x330000, emissiveIntensity: 0.15 });
  const dark = mat(makeTex('amb-d', (ctx, s) => paintPaint(ctx, s, '#263238', '#607d8b')), 0xffffff);
  addBox(root, 2.5, 1.25, 1.3, white, 0, 1.0, 0, 171);
  addBox(root, 0.9, 0.7, 1.25, white, 1.0, 0.95, 0, 172);
  addBox(root, 0.7, 0.35, 1.15, dark, 1.0, 1.15, 0, 173);
  addBox(root, 0.55, 0.55, 0.08, red, 0, 1.15, 0.66, 174);
  addBox(root, 0.55, 0.12, 0.08, red, 0, 1.15, 0.66, 175, Math.PI / 2, false);
  const lightbar = addBox(root, 0.7, 0.12, 0.35, red, 0.2, 1.7, 0, 176, 0, false);
  root.userData.blink = lightbar;
  headlight(root, 1.35, 0.7, 0.45);
  headlight(root, 1.35, 0.7, -0.45);
  wheel(root, 0.8, 0.35, 0.7, 0.95, 177);
  wheel(root, 0.8, 0.35, -0.7, 0.95, 178);
  wheel(root, -0.8, 0.35, 0.7, 0.95, 179);
  wheel(root, -0.8, 0.35, -0.7, 0.95, 180);
  return finishRoot(root, 1.9);
}

function createYacht() {
  const root = new THREE.Group();
  root.name = 'yacht';
  const white = mat(makeTex('yacht-w', (ctx, s) => paintPaint(ctx, s, '#f5f5f5', '#b3e5fc')), 0xffffff, { metalness: 0.2 });
  const navy = mat(makeTex('yacht-n', (ctx, s) => paintPaint(ctx, s, '#1a237e', '#7986cb')), 0xffffff);
  const wood = mat(makeTex('yacht-wood', (ctx, s) => paintWood(ctx, s)), 0xffffff, { roughness: 0.75 });
  addBox(root, 3.6, 0.5, 1.2, white, 0, 0.45, 0, 181);
  addBox(root, 2.4, 0.35, 1.0, white, -0.2, 0.85, 0, 182);
  addBox(root, 1.1, 0.55, 0.85, navy, -0.4, 1.2, 0, 183);
  addBox(root, 1.8, 0.06, 0.9, wood, 0.6, 0.75, 0, 184, 0, false);
  addCyl(root, 0.04, 0.04, 1.2, white, -0.9, 1.6, 0, 185, 0, 0, false);
  root.userData.bob = 0.035;
  return finishRoot(root, 2.3);
}

function createTank() {
  const root = new THREE.Group();
  root.name = 'tank';
  const green = mat(makeTex('tank-g', (ctx, s) => paintPaint(ctx, s, '#556b2f', '#a8b86a')), 0xffffff, { roughness: 0.7 });
  const dark = mat(makeTex('tank-d', (ctx, s) => paintPaint(ctx, s, '#2e3b1f', '#6b7c45')), 0xffffff);
  const metal = mat(makeTex('tank-m', (ctx, s) => paintMetal(ctx, s, '#9e9e9e', '#616161')), 0xffffff, { metalness: 0.7 });
  addBox(root, 2.6, 0.7, 1.5, green, 0, 0.7, 0, 191);
  addBox(root, 1.4, 0.55, 1.2, green, -0.1, 1.25, 0, 192);
  addCyl(root, 0.1, 0.12, 1.6, metal, 1.1, 1.3, 0, 193, 0, Math.PI / 2);
  addBox(root, 2.5, 0.35, 0.25, dark, 0, 0.45, 0.75, 194, 0, false);
  addBox(root, 2.5, 0.35, 0.25, dark, 0, 0.45, -0.75, 195, 0, false);
  wheel(root, 0.8, 0.32, 0.85, 0.7, 196);
  wheel(root, 0, 0.32, 0.85, 0.7, 197);
  wheel(root, -0.8, 0.32, 0.85, 0.7, 198);
  wheel(root, 0.8, 0.32, -0.85, 0.7, 199);
  wheel(root, 0, 0.32, -0.85, 0.7, 200);
  wheel(root, -0.8, 0.32, -0.85, 0.7, 201);
  return finishRoot(root, 2.1);
}

function createGarbage() {
  const root = new THREE.Group();
  root.name = 'garbage';
  const orange = mat(makeTex('gar-o', (ctx, s) => paintPaint(ctx, s, '#ef6c00', '#ffcc80')), 0xffffff);
  const grey = mat(makeTex('gar-g', (ctx, s) => paintPaint(ctx, s, '#78909c', '#cfd8dc')), 0xffffff);
  const dark = mat(makeTex('gar-d', (ctx, s) => paintPaint(ctx, s, '#37474f', '#90a4ae')), 0xffffff);
  addBox(root, 2.8, 1.5, 1.4, orange, -0.15, 1.15, 0, 211);
  addBox(root, 0.9, 0.75, 1.35, grey, 1.15, 0.95, 0, 212);
  addBox(root, 0.7, 0.4, 1.25, dark, 1.15, 1.15, 0, 213);
  addBox(root, 0.35, 1.1, 1.35, grey, -1.4, 1.2, 0, 214);
  headlight(root, 1.55, 0.7, 0.45);
  headlight(root, 1.55, 0.7, -0.45);
  wheel(root, 0.9, 0.38, 0.75, 1.05, 215);
  wheel(root, 0.9, 0.38, -0.75, 1.05, 216);
  wheel(root, -0.9, 0.38, 0.75, 1.05, 217);
  wheel(root, -0.9, 0.38, -0.75, 1.05, 218);
  return finishRoot(root, 2.1);
}

function createRocket() {
  const root = new THREE.Group();
  root.name = 'rocket';
  const white = mat(makeTex('rok-w', (ctx, s) => paintPaint(ctx, s, '#eceff1', '#90caf9')), 0xffffff, { metalness: 0.35 });
  const red = mat(makeTex('rok-r', (ctx, s) => paintPaint(ctx, s, '#c62828', '#ef9a9a')), 0xffffff);
  const gold = mat(makeTex('rok-g', (ctx, s) => paintMetal(ctx, s, '#ffe082', '#ffb300')), 0xffffff, {
    metalness: 0.8,
    roughness: 0.3,
    emissive: 0x332200,
    emissiveIntensity: 0.25,
  });
  addCyl(root, 0.35, 0.45, 2.2, white, 0, 1.3, 0, 221);
  addCyl(root, 0.01, 0.35, 0.55, red, 0, 2.55, 0, 222);
  addBox(root, 0.12, 0.7, 0.55, red, 0.4, 0.7, 0, 223, 0, false);
  addBox(root, 0.12, 0.7, 0.55, red, -0.4, 0.7, 0, 224, 0, false);
  addBox(root, 0.55, 0.12, 0.12, red, 0, 0.7, 0.4, 225, 0, false);
  addCyl(root, 0.2, 0.28, 0.25, gold, 0, 0.35, 0, 226, 0, 0, false);
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.45, 8),
    new THREE.MeshStandardMaterial({ color: 0xff9800, emissive: 0xff5722, emissiveIntensity: 0.8, flatShading: true })
  );
  flame.position.set(0, 0.05, 0);
  flame.rotation.x = Math.PI;
  root.add(flame);
  root.userData.flame = flame;
  root.userData.bob = 0.04;
  return finishRoot(root, 1.4);
}

/** Soft ambient props for richer yard. */
function _makeTree(kind, scale = 1) {
  const tree = new THREE.Group();
  const trunkH = (kind === 'pine' ? 1.1 : 0.75) * scale;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07 * scale, 0.11 * scale, trunkH, 6),
    new THREE.MeshStandardMaterial({ color: 0x6a4430, roughness: 0.9, flatShading: true })
  );
  trunk.position.y = trunkH * 0.5;
  trunk.castShadow = true;
  tree.add(trunk);

  const greens = [0x3a7a3a, 0x2f6b34, 0x4a8a42, 0x356b3a];
  if (kind === 'pine') {
    for (let t = 0; t < 3; t++) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry((0.55 - t * 0.1) * scale, 0.7 * scale, 7),
        new THREE.MeshStandardMaterial({ color: greens[t % greens.length], roughness: 0.85, flatShading: true })
      );
      cone.position.y = (0.85 + t * 0.45) * scale;
      cone.castShadow = true;
      tree.add(cone);
    }
  } else {
    const layers = kind === 'bushy' ? 4 : 3;
    for (let i = 0; i < layers; i++) {
      const r = (0.35 + Math.random() * 0.28) * scale;
      const crown = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 0),
        new THREE.MeshStandardMaterial({
          color: greens[i % greens.length],
          roughness: 0.88,
          flatShading: true,
        })
      );
      crown.position.set(
        (Math.random() - 0.5) * 0.25 * scale,
        (0.85 + i * 0.22) * scale,
        (Math.random() - 0.5) * 0.25 * scale
      );
      crown.castShadow = true;
      tree.add(crown);
    }
  }
  return tree;
}

export function createYardDecor() {
  const group = new THREE.Group();
  group.name = 'yardDecor';

  const kinds = ['round', 'pine', 'bushy', 'round', 'pine', 'bushy'];
  for (let i = 0; i < 14; i++) {
    const kind = kinds[i % kinds.length];
    const scale = 0.85 + (i % 5) * 0.08;
    const tree = _makeTree(kind, scale);
    const ang = (i / 14) * Math.PI * 2 + 0.15;
    const radius = 10.8 + (i % 3) * 0.9;
    tree.position.set(Math.cos(ang) * radius, 0, Math.sin(ang) * radius);
    tree.rotation.y = ang;
    tree.userData.sway = 0.35 + Math.random() * 0.45;
    tree.userData.swayPhase = Math.random() * Math.PI * 2;
    group.add(tree);
  }

  // Low hedges near pad
  for (let i = 0; i < 8; i++) {
    const bush = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.28 + (i % 3) * 0.06, 0),
      new THREE.MeshStandardMaterial({ color: 0x3d7a40, roughness: 0.9, flatShading: true })
    );
    const ang = (i / 8) * Math.PI * 2 + 0.4;
    bush.position.set(Math.cos(ang) * 6.2, 0.22, Math.sin(ang) * 6.2);
    bush.scale.y = 0.7;
    bush.castShadow = true;
    group.add(bush);
  }

  // Traffic cones with stripes
  for (let i = 0; i < 6; i++) {
    const coneG = new THREE.Group();
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.48, 8),
      new THREE.MeshStandardMaterial({ color: 0xff6a3a, roughness: 0.55, flatShading: true })
    );
    cone.position.y = 0.24;
    cone.castShadow = true;
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.14, 0.06, 8),
      new THREE.MeshStandardMaterial({ color: 0xf5f0e6, roughness: 0.7, flatShading: true })
    );
    stripe.position.y = 0.22;
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.04, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x2a3036, flatShading: true })
    );
    base.position.y = 0.02;
    coneG.add(base, cone, stripe);
    const ang = (i / 6) * Math.PI * 2;
    coneG.position.set(Math.cos(ang) * 5.15, 0, Math.sin(ang) * 5.15);
    group.add(coneG);
  }

  // Shed with door + window
  const shed = new THREE.Group();
  const shedBody = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 1.5, 1.7),
    new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.85, flatShading: true })
  );
  shedBody.position.y = 0.75;
  shedBody.castShadow = true;
  shedBody.receiveShadow = true;
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(1.7, 0.55, 4),
    new THREE.MeshStandardMaterial({ color: 0x5d4037, roughness: 0.8, flatShading: true })
  );
  roof.position.y = 1.75;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.9, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x4e342e, flatShading: true })
  );
  door.position.set(0, 0.5, 0.88);
  const win = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.35, 0.05),
    new THREE.MeshStandardMaterial({
      color: 0x9ad4ef,
      emissive: 0x3a6a80,
      emissiveIntensity: 0.2,
      roughness: 0.35,
      metalness: 0.1,
    })
  );
  win.position.set(0.7, 0.95, 0.88);
  shed.add(shedBody, roof, door, win);
  shed.position.set(-8.5, 0, -6);
  group.add(shed);

  // Brand billboard
  const bill = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.08, 2.4, 6),
    new THREE.MeshStandardMaterial({ color: 0x607080, roughness: 0.5, metalness: 0.4, flatShading: true })
  );
  pole.position.y = 1.2;
  pole.castShadow = true;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.2, 0.12),
    new THREE.MeshStandardMaterial({
      color: 0xffb347,
      flatShading: true,
      emissive: 0x553300,
      emissiveIntensity: 0.2,
      roughness: 0.55,
    })
  );
  board.position.y = 2.45;
  board.castShadow = true;
  const boardFrame = new THREE.Mesh(
    new THREE.BoxGeometry(2.75, 1.35, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x37474f, flatShading: true })
  );
  boardFrame.position.y = 2.45;
  boardFrame.position.z = -0.04;
  bill.add(pole, boardFrame, board);
  bill.position.set(9, 0, -4);
  group.add(bill);

  // Fence posts along back
  for (let i = 0; i < 10; i++) {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.9, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x7a5c42, flatShading: true })
    );
    post.position.set(-10 + i * 2.2, 0.45, -12);
    post.castShadow = true;
    group.add(post);
    if (i < 9) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.08, 0.06),
        new THREE.MeshStandardMaterial({ color: 0x8d6e55, flatShading: true })
      );
      rail.position.set(-10 + i * 2.2 + 1.1, 0.55, -12);
      group.add(rail);
    }
  }

  return group;
}

export function animateSpawn(root, duration = 0.55) {
  root.scale.setScalar(0.01);
  let raf = 0;
  let cancelled = false;
  const start = performance.now();
  const tick = (now) => {
    if (cancelled) return;
    const t = Math.min(1, (now - start) / (duration * 1000));
    const e = 1 - Math.pow(1 - t, 3);
    const overshoot = t < 1 ? e * (1 + 0.08 * Math.sin(t * Math.PI)) : 1;
    root.scale.setScalar(Math.max(0.01, overshoot));
    if (t < 1) raf = requestAnimationFrame(tick);
    else root.scale.setScalar(1);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    cancelled = true;
    if (raf) cancelAnimationFrame(raf);
    root.scale.setScalar(1);
  };
}

export function disposeObject(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.isMesh) {
      if (obj.geometry) obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        m.dispose();
      }
    }
  });
  if (root.parent) root.parent.remove(root);
}

/** Create a collectible golden crate mesh. */
export function createGoldCrate() {
  const root = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.45, 0.55),
    new THREE.MeshStandardMaterial({
      color: 0xffc107,
      metalness: 0.7,
      roughness: 0.35,
      emissive: 0x664400,
      emissiveIntensity: 0.35,
      flatShading: true,
    })
  );
  box.castShadow = true;
  const ribbon = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.1, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xff1744, flatShading: true })
  );
  ribbon.position.y = 0.05;
  root.add(box, ribbon);
  root.userData.spin = true;
  root.userData.bob = 0.08;
  return root;
}
