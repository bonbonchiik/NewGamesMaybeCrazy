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
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(12 + i * 22, size - 28, 14, 8);
  }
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
  // Wheels stay decorative (no dirt maps) so progress tracks body panels.
  const tire = addCyl(parent, 0.38 * scale, 0.38 * scale, 0.22 * scale, rubber, x, y, z, seed, 0, Math.PI / 2, false);
  addCyl(parent, 0.18 * scale, 0.18 * scale, 0.24 * scale, rim, x, y, z, seed + 1, 0, Math.PI / 2, false);
  return tire;
}

export const OBJECT_DEFS = [
  { id: 'suv', name: 'Грязный внедорожник', rewardPerPercent: 1.2 },
  { id: 'tractor', name: 'Старый трактор', rewardPerPercent: 1.35 },
  { id: 'heli', name: 'Вертолёт', rewardPerPercent: 1.5 },
  { id: 'boat', name: 'Катер', rewardPerPercent: 1.4 },
  { id: 'kiosk', name: 'Киоск с бургерами', rewardPerPercent: 1.6 },
];

export function createWashObject(id) {
  switch (id) {
    case 'suv':
      return createSUV();
    case 'tractor':
      return createTractor();
    case 'heli':
      return createHelicopter();
    case 'boat':
      return createBoat();
    case 'kiosk':
      return createKiosk();
    default:
      return createSUV();
  }
}

function createSUV() {
  const root = new THREE.Group();
  root.name = 'suv';

  const bodyTex = makeTex('suv-body', (ctx, s) => paintPaint(ctx, s, '#2f6fed', '#b8d4ff'));
  const darkTex = makeTex('suv-dark', (ctx, s) => paintPaint(ctx, s, '#1d2430', '#5b677a'));
  const glassTex = makeTex('glass', (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, s, s);
    g.addColorStop(0, '#cfefff');
    g.addColorStop(1, '#6aa7c8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });

  const body = mat(bodyTex, 0xffffff, { roughness: 0.4, metalness: 0.25 });
  const dark = mat(darkTex, 0xffffff, { roughness: 0.7 });
  const glass = mat(glassTex, 0xffffff, { roughness: 0.15, metalness: 0.4 });

  addBox(root, 2.4, 0.7, 1.3, body, 0, 0.75, 0, 11);
  addBox(root, 1.4, 0.55, 1.22, body, -0.15, 1.25, 0, 12);
  addBox(root, 1.15, 0.4, 1.18, glass, -0.1, 1.28, 0, 13);
  addBox(root, 2.45, 0.12, 1.36, dark, 0, 0.42, 0, 14, 0, false);
  addBox(root, 0.35, 0.18, 1.28, dark, 1.15, 0.95, 0, 15, 0, false);
  addBox(root, 0.2, 0.15, 0.55, body, -1.25, 0.95, 0.35, 16, 0, false);
  addBox(root, 0.2, 0.15, 0.55, body, -1.25, 0.95, -0.35, 17, 0, false);

  wheel(root, 0.75, 0.38, 0.72, 1, 21);
  wheel(root, 0.75, 0.38, -0.72, 1, 22);
  wheel(root, -0.75, 0.38, 0.72, 1, 23);
  wheel(root, -0.75, 0.38, -0.72, 1, 24);

  root.userData.groundY = 0;
  return root;
}

function createTractor() {
  const root = new THREE.Group();
  root.name = 'tractor';

  const green = mat(makeTex('tractor-g', (ctx, s) => paintPaint(ctx, s, '#3f8f2e', '#d7f7a8')), 0xffffff, {
    roughness: 0.55,
    metalness: 0.1,
  });
  const yellow = mat(makeTex('tractor-y', (ctx, s) => paintPaint(ctx, s, '#e2b03a', '#fff3b0')), 0xffffff, {
    roughness: 0.5,
  });
  const metal = mat(makeTex('tractor-m', (ctx, s) => paintMetal(ctx, s, '#b9c0c8', '#6d757f')), 0xffffff, {
    roughness: 0.35,
    metalness: 0.75,
  });
  const black = mat(makeTex('tractor-b', (ctx, s) => paintPaint(ctx, s, '#222', '#555')), 0xffffff, {
    roughness: 0.85,
  });

  addBox(root, 1.6, 0.7, 1.1, green, 0.1, 0.95, 0, 31);
  addBox(root, 0.9, 0.85, 1.0, green, -0.55, 1.55, 0, 32);
  addBox(root, 0.7, 0.55, 0.9, yellow, -0.55, 1.6, 0, 33);
  addBox(root, 0.7, 0.25, 1.15, metal, 0.85, 0.7, 0, 34);
  addCyl(root, 0.18, 0.18, 0.9, metal, 0.9, 1.15, 0, 35, 0, Math.PI / 2, false);

  wheel(root, -0.55, 0.7, 0.7, 1.7, 36);
  wheel(root, -0.55, 0.7, -0.7, 1.7, 37);
  wheel(root, 0.75, 0.4, 0.55, 0.9, 38);
  wheel(root, 0.75, 0.4, -0.55, 0.9, 39);
  addBox(root, 0.5, 0.15, 0.9, black, 1.15, 0.55, 0, 40, 0, false);

  root.userData.groundY = 0;
  return root;
}

function createHelicopter() {
  const root = new THREE.Group();
  root.name = 'heli';

  const white = mat(makeTex('heli-w', (ctx, s) => paintPaint(ctx, s, '#f2f5f8', '#9bb4c8')), 0xffffff, {
    roughness: 0.4,
    metalness: 0.3,
  });
  const orange = mat(makeTex('heli-o', (ctx, s) => paintPaint(ctx, s, '#ff7a18', '#ffd0a8')), 0xffffff, {
    roughness: 0.45,
  });
  const glass = mat(makeTex('heli-g', (ctx, s) => {
    ctx.fillStyle = '#8fd6ff';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(10, 10, s - 40, s - 50);
  }), 0xffffff, { roughness: 0.2, metalness: 0.5 });
  const dark = mat(makeTex('heli-d', (ctx, s) => paintMetal(ctx, s, '#444', '#222')), 0xffffff, {
    metalness: 0.6,
    roughness: 0.4,
  });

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

  addBox(root, 0.12, 0.55, 0.12, dark, 0.5, 0.55, 0.45, 58, 0, false);
  addBox(root, 0.12, 0.55, 0.12, dark, 0.5, 0.55, -0.45, 59, 0, false);
  addBox(root, 0.12, 0.55, 0.12, dark, -0.6, 0.55, 0.45, 60, 0, false);
  addBox(root, 0.12, 0.55, 0.12, dark, -0.6, 0.55, -0.45, 61, 0, false);
  addBox(root, 1.6, 0.08, 0.16, dark, 0, 0.28, 0.5, 62, 0, false);
  addBox(root, 1.6, 0.08, 0.16, dark, 0, 0.28, -0.5, 63, 0, false);

  root.userData.groundY = 0;
  return root;
}

function createBoat() {
  const root = new THREE.Group();
  root.name = 'boat';

  const hull = mat(makeTex('boat-h', (ctx, s) => paintPaint(ctx, s, '#f4f7fb', '#8ec3e6')), 0xffffff, {
    roughness: 0.35,
    metalness: 0.2,
  });
  const stripe = mat(makeTex('boat-s', (ctx, s) => paintPaint(ctx, s, '#e23d3d', '#ffb3b3')), 0xffffff);
  const cabin = mat(makeTex('boat-c', (ctx, s) => paintPaint(ctx, s, '#2f8cff', '#b6dcff')), 0xffffff, {
    metalness: 0.25,
  });
  const wood = mat(makeTex('boat-w', (ctx, s) => paintWood(ctx, s)), 0xffffff, { roughness: 0.8 });

  addBox(root, 3.0, 0.45, 1.15, hull, 0, 0.45, 0, 71);
  addBox(root, 2.5, 0.25, 1.0, hull, 0.1, 0.75, 0, 72);
  addBox(root, 2.9, 0.12, 0.18, stripe, 0, 0.55, 0.52, 73);
  addBox(root, 2.9, 0.12, 0.18, stripe, 0, 0.55, -0.52, 74);
  addBox(root, 0.9, 0.55, 0.85, cabin, -0.2, 1.1, 0, 75);
  addBox(root, 0.55, 0.35, 0.75, wood, 0.85, 0.95, 0, 76, 0, false);
  addCyl(root, 0.12, 0.16, 0.35, hull, 1.35, 0.55, 0, 77, 0, 0, false);

  root.userData.groundY = 0;
  return root;
}

function createKiosk() {
  const root = new THREE.Group();
  root.name = 'kiosk';

  const red = mat(makeTex('kiosk-r', (ctx, s) => paintPaint(ctx, s, '#d64545', '#ffb4b4')), 0xffffff);
  const cream = mat(makeTex('kiosk-c', (ctx, s) => paintPaint(ctx, s, '#f3e2c4', '#c9a87a')), 0xffffff, {
    roughness: 0.7,
  });
  const sign = mat(
    makeTex('kiosk-sign', (ctx, s) => {
      ctx.fillStyle = '#fff4d6';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#d64545';
      ctx.fillRect(8, 18, s - 16, 40);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BURGER', s / 2, 46);
      ctx.fillStyle = '#8b5a2b';
      ctx.beginPath();
      ctx.arc(s / 2, 90, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3f8f2e';
      ctx.fillRect(s / 2 - 16, 86, 32, 6);
      ctx.fillStyle = '#e2b03a';
      ctx.fillRect(s / 2 - 18, 78, 36, 8);
    }),
    0xffffff,
    { roughness: 0.55 }
  );
  const metal = mat(makeTex('kiosk-m', (ctx, s) => paintMetal(ctx, s, '#dfe6ee', '#8e99a6')), 0xffffff, {
    metalness: 0.65,
    roughness: 0.3,
  });

  addBox(root, 2.2, 1.6, 1.4, cream, 0, 0.9, 0, 81);
  addBox(root, 2.35, 0.25, 1.55, red, 0, 1.8, 0, 82);
  addBox(root, 1.5, 0.7, 0.08, sign, 0, 1.25, 0.72, 83);
  addBox(root, 1.2, 0.08, 0.7, metal, 0, 0.95, 0.55, 84, 0, false);
  addBox(root, 0.35, 0.7, 0.08, metal, -0.7, 1.05, 0.72, 85, 0, false);
  addBox(root, 0.35, 0.7, 0.08, metal, 0.7, 1.05, 0.72, 86, 0, false);
  addCyl(root, 0.05, 0.05, 1.1, metal, -1.0, 1.4, -0.5, 87, 0, 0, false);
  addCyl(root, 0.05, 0.05, 1.1, metal, 1.0, 1.4, -0.5, 88, 0, 0, false);
  addBox(root, 2.2, 0.08, 0.5, red, 0, 1.95, -0.2, 89, 0, false);

  root.userData.groundY = 0;
  return root;
}

/**
 * Smooth pop-in animation via scale. Returns a disposer that cancels RAF.
 */
export function animateSpawn(root, duration = 0.55) {
  root.scale.setScalar(0.01);
  let t = 0;
  let raf = 0;
  let cancelled = false;
  const start = performance.now();

  const tick = (now) => {
    if (cancelled) return;
    t = Math.min(1, (now - start) / (duration * 1000));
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
        // Shared cached maps are kept; only dispose non-cached unique maps
        if (m.map && !TEX_CACHE.has(findCacheKey(m.map))) {
          // do not dispose shared
        }
        m.dispose();
      }
    }
  });
  if (root.parent) root.parent.remove(root);
}

function findCacheKey(tex) {
  for (const [k, v] of TEX_CACHE.entries()) {
    if (v === tex) return k;
  }
  return null;
}
