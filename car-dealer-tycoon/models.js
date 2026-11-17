import * as THREE from 'three';

const BODY_COLORS = [
  '#c62828', '#1565c0', '#2e7d32', '#f9a825',
  '#6a1b9a', '#00838f', '#ef6c00', '#455a64',
  '#ad1457', '#283593'
];

export const CAR_TYPES = [
  { id: 'sedan', name: 'Седан', buyMin: 900, buyMax: 1400, sellMult: 1.7 },
  { id: 'hatchback', name: 'Хэтчбек', buyMin: 700, buyMax: 1100, sellMult: 1.65 },
  { id: 'jeep', name: 'Джип', buyMin: 1400, buyMax: 2100, sellMult: 1.8 },
  { id: 'pickup', name: 'Пикап', buyMin: 1200, buyMax: 1800, sellMult: 1.75 },
  { id: 'sportscar', name: 'Спорткар', buyMin: 2200, buyMax: 3200, sellMult: 1.95 },
  { id: 'van', name: 'Фургон', buyMin: 1000, buyMax: 1600, sellMult: 1.6 }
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
    case 'van': return { w: 1.8, h: 0.85, l: 3.7, cabinH: 0.85, cabinL: 2.5, cabinZ: -0.15 };
    default: return { w: 1.65, h: 0.55, l: 3.5, cabinH: 0.55, cabinL: 1.7, cabinZ: -0.15 };
  }
}

/**
 * Procedural low-poly car with dirt/scratch canvas texture.
 */
export function createCarMesh(typeId = 'sedan', options = {}) {
  const type = CAR_TYPES.find((t) => t.id === typeId) || CAR_TYPES[0];
  const color = options.color || pick(BODY_COLORS);
  const dirt = options.dirt ?? rand(0.55, 0.95);
  const group = new THREE.Group();
  group.name = `car-${type.id}`;

  const dims = bodyDims(type.id);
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

  const body = new THREE.Mesh(new THREE.BoxGeometry(dims.w, dims.h, dims.l), bodyMat);
  body.position.y = 0.45 + (type.id === 'jeep' || type.id === 'van' ? 0.12 : 0);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w * 0.9, dims.cabinH, dims.cabinL),
    bodyMat
  );
  cabin.position.set(0, body.position.y + dims.h * 0.55 + dims.cabinH * 0.35, dims.cabinZ);
  cabin.castShadow = true;
  group.add(cabin);

  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w * 0.82, dims.cabinH * 0.7, 0.08),
    glassMat
  );
  windshield.position.set(0, cabin.position.y + 0.05, cabin.position.z + dims.cabinL * 0.42);
  windshield.rotation.x = -0.25;
  group.add(windshield);

  if (type.id === 'pickup') {
    const bed = new THREE.Mesh(
      new THREE.BoxGeometry(dims.w * 0.92, 0.28, 1.35),
      new THREE.MeshStandardMaterial({ color: 0x37474f, roughness: 0.8 })
    );
    bed.position.set(0, body.position.y + 0.1, -1.05);
    bed.castShadow = true;
    group.add(bed);
  }

  if (type.id === 'sportscar') {
    const spoiler = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.08, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x212121, metalness: 0.5 })
    );
    spoiler.position.set(0, body.position.y + 0.35, -1.55);
    group.add(spoiler);
  }

  const wheelY = 0.28;
  const wheelZ = dims.l * 0.32;
  const wheelX = dims.w * 0.52;
  const wheels = [
    addWheel(group, -wheelX, wheelY, wheelZ),
    addWheel(group, wheelX, wheelY, wheelZ),
    addWheel(group, -wheelX, wheelY, -wheelZ),
    addWheel(group, wheelX, wheelY, -wheelZ)
  ];

  const lightGeo = new THREE.BoxGeometry(0.22, 0.12, 0.08);
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff59d, emissive: 0xffecb3, emissiveIntensity: 0.4 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xff1744, emissive: 0xb71c1c, emissiveIntensity: 0.35 });
  [-0.45, 0.45].forEach((ox) => {
    const h = new THREE.Mesh(lightGeo, headMat);
    h.position.set(ox, body.position.y, dims.l * 0.5);
    group.add(h);
    const t = new THREE.Mesh(lightGeo, tailMat);
    t.position.set(ox, body.position.y, -dims.l * 0.5);
    group.add(t);
  });

  group.userData = {
    typeId: type.id,
    typeName: type.name,
    color,
    dirt,
    bodyMat,
    paint,
    wheels,
    sellMult: type.sellMult
  };

  group.scale.setScalar(0.001);
  return group;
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

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skin);
  head.position.y = 1.72;
  head.castShadow = true;
  g.add(head);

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

  g.userData = { leftArm, rightArm, leftLeg, rightLeg, walkPhase: 0 };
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
}

export function createCustomer(isVip = false) {
  const g = new THREE.Group();
  g.name = isVip ? 'vip-customer' : 'customer';

  const shirtColor = isVip ? 0xffc107 : pick([0xe53935, 0x43a047, 0x1e88e5, 0x8e24aa, 0xffffff]);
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

  if (isVip) {
    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.22, 5),
      new THREE.MeshStandardMaterial({ color: 0xffd54f, metalness: 0.7, roughness: 0.3, emissive: 0xffa000, emissiveIntensity: 0.25 })
    );
    crown.position.y = 1.92;
    g.add(crown);
  }

  const think = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createEmojiTexture('💭'),
      transparent: true,
      depthTest: false
    })
  );
  think.scale.set(0.7, 0.7, 0.7);
  think.position.set(0, 2.2, 0);
  think.visible = false;
  g.add(think);

  g.userData = {
    leftArm, rightArm, leftLeg, rightLeg, walkPhase: 0, think, isVip, scaleAnim: 0
  };
  g.scale.setScalar(0.001);
  return g;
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

  return root;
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
