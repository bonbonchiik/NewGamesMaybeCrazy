import * as THREE from 'three';

const box = new THREE.BoxGeometry(1, 1, 1);
const sphere = new THREE.SphereGeometry(0.5, 12, 12);
const cone = new THREE.ConeGeometry(0.45, 0.7, 8);
const torus = new THREE.TorusGeometry(0.42, 0.06, 8, 16);
const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);

/** Module-level primitives — never dispose these from Level/character cleanup. */
export const SHARED_GEOMETRIES = new Set([box, sphere, cone, torus, cyl]);
for (const geo of SHARED_GEOMETRIES) {
  geo.userData = { ...(geo.userData || {}), shared: true };
}

export function isSharedGeometry(geo) {
  return !!(geo && (SHARED_GEOMETRIES.has(geo) || geo.userData?.shared));
}

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.45,
    metalness: opts.metalness ?? 0.12,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: !!opts.transparent,
    opacity: opts.opacity ?? 1,
  });
}

function addShadowDisc(parent, y = -0.52, scale = 1.05) {
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.5 * scale, 20),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = y;
  parent.add(disc);
  return disc;
}

export function createCharacterMesh(hexColor, { hat = null, aura = null, detailed = true } = {}) {
  const root = new THREE.Group();
  const color = new THREE.Color(hexColor);
  const bodyMat = mat(color, { roughness: 0.42, metalness: 0.08 });
  const dark = mat(color.clone().multiplyScalar(0.68), { roughness: 0.5 });
  const light = mat(0xffffff, { roughness: 0.25 });
  const ink = mat(0x0b1220, { roughness: 0.6 });

  const hips = new THREE.Mesh(box, dark);
  hips.scale.set(0.72, 0.22, 0.48);
  hips.position.y = -0.18;
  hips.castShadow = true;
  root.add(hips);

  const torso = new THREE.Mesh(box, bodyMat);
  torso.scale.set(0.74, 0.62, 0.48);
  torso.position.y = 0.18;
  torso.castShadow = true;
  root.add(torso);

  const head = new THREE.Mesh(sphere, bodyMat);
  head.scale.set(0.72, 0.68, 0.72);
  head.position.y = 0.78;
  head.castShadow = true;
  root.add(head);

  if (detailed) {
    const eyeWhiteL = new THREE.Mesh(sphere, light);
    eyeWhiteL.scale.set(0.22, 0.22, 0.14);
    eyeWhiteL.position.set(-0.16, 0.82, 0.28);
    const eyeWhiteR = eyeWhiteL.clone();
    eyeWhiteR.position.x = 0.16;
    root.add(eyeWhiteL, eyeWhiteR);

    const pupilL = new THREE.Mesh(sphere, ink);
    pupilL.scale.set(0.11, 0.11, 0.08);
    pupilL.position.set(-0.16, 0.82, 0.34);
    const pupilR = pupilL.clone();
    pupilR.position.x = 0.16;
    root.add(pupilL, pupilR);

    const armL = new THREE.Mesh(box, dark);
    armL.scale.set(0.2, 0.48, 0.2);
    armL.position.set(-0.52, 0.12, 0);
    armL.castShadow = true;
    const armR = armL.clone();
    armR.position.x = 0.52;
    root.add(armL, armR);

    const handL = new THREE.Mesh(sphere, bodyMat);
    handL.scale.set(0.22, 0.22, 0.22);
    handL.position.set(-0.52, -0.16, 0);
    const handR = handL.clone();
    handR.position.x = 0.52;
    root.add(handL, handR);

    const legL = new THREE.Mesh(box, dark);
    legL.scale.set(0.22, 0.36, 0.26);
    legL.position.set(-0.18, -0.48, 0);
    legL.castShadow = true;
    const legR = legL.clone();
    legR.position.x = 0.18;
    root.add(legL, legR);

    const footL = new THREE.Mesh(box, ink);
    footL.scale.set(0.26, 0.1, 0.36);
    footL.position.set(-0.18, -0.68, 0.04);
    const footR = footL.clone();
    footR.position.x = 0.18;
    root.add(footL, footR);

    const pack = new THREE.Mesh(box, dark);
    pack.scale.set(0.38, 0.32, 0.16);
    pack.position.set(0, 0.2, -0.32);
    root.add(pack);

    root.userData.limbs = { armL, armR, legL, legR };
  }

  const hatMesh = buildHat(hat);
  if (hatMesh) {
    hatMesh.position.y = 1.08;
    root.add(hatMesh);
    root.userData.hat = hatMesh;
  }

  if (aura?.color) {
    const auraMesh = new THREE.Mesh(
      sphere,
      mat(aura.color, {
        transparent: true,
        opacity: 0.18,
        emissive: aura.color,
        emissiveIntensity: 0.6,
        roughness: 1,
        metalness: 0,
      }),
    );
    auraMesh.scale.setScalar(1.6);
    auraMesh.position.y = 0.15;
    root.add(auraMesh);
    root.userData.aura = auraMesh;
  }

  addShadowDisc(root);
  root.userData.bodyMat = bodyMat;
  root.userData.materials = [bodyMat, dark, light, ink];
  return root;
}

function buildHat(hat) {
  if (!hat || hat.shape === 'none' || !hat.color) return null;
  const group = new THREE.Group();
  const m = mat(hat.color, { metalness: 0.25, roughness: 0.35 });
  switch (hat.shape) {
    case 'cap': {
      const brim = new THREE.Mesh(cyl, m);
      brim.scale.set(0.95, 0.08, 0.95);
      const top = new THREE.Mesh(cyl, m);
      top.scale.set(0.62, 0.28, 0.62);
      top.position.y = 0.16;
      group.add(brim, top);
      break;
    }
    case 'cone': {
      const c = new THREE.Mesh(cone, m);
      c.position.y = 0.25;
      group.add(c);
      break;
    }
    case 'crown': {
      for (let i = 0; i < 5; i += 1) {
        const spike = new THREE.Mesh(box, m);
        spike.scale.set(0.12, 0.35 + (i % 2) * 0.15, 0.12);
        const a = (i / 5) * Math.PI * 2;
        spike.position.set(Math.cos(a) * 0.28, 0.22, Math.sin(a) * 0.28);
        group.add(spike);
      }
      const band = new THREE.Mesh(cyl, m);
      band.scale.set(0.78, 0.14, 0.78);
      group.add(band);
      break;
    }
    case 'helm': {
      const dome = new THREE.Mesh(sphere, m);
      dome.scale.set(0.9, 0.7, 0.9);
      dome.position.y = 0.1;
      group.add(dome);
      break;
    }
    case 'prop': {
      const base = new THREE.Mesh(box, m);
      base.scale.set(0.25, 0.2, 0.25);
      const blade = new THREE.Mesh(box, m);
      blade.scale.set(1.1, 0.08, 0.18);
      blade.position.y = 0.28;
      group.add(base, blade);
      group.userData.spin = blade;
      break;
    }
    case 'horn': {
      const h1 = new THREE.Mesh(cone, m);
      h1.scale.set(0.45, 0.7, 0.45);
      h1.position.set(-0.28, 0.25, 0);
      h1.rotation.z = 0.45;
      const h2 = h1.clone();
      h2.position.x = 0.28;
      h2.rotation.z = -0.45;
      group.add(h1, h2);
      break;
    }
    case 'halo': {
      const ring = new THREE.Mesh(torus, mat(hat.color, { emissive: hat.color, emissiveIntensity: 0.7 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.35;
      group.add(ring);
      break;
    }
    case 'crystal': {
      const c = new THREE.Mesh(cone, mat(hat.color, { emissive: hat.color, emissiveIntensity: 0.45, metalness: 0.4 }));
      c.position.y = 0.3;
      group.add(c);
      break;
    }
    case 'dragon': {
      const crest = new THREE.Mesh(box, m);
      crest.scale.set(0.2, 0.55, 0.7);
      crest.position.set(0, 0.25, -0.1);
      group.add(crest);
      break;
    }
    default:
      break;
  }
  return group;
}

export function animateCharacter(root, time, moving, speed = 1) {
  if (!root?.userData?.limbs) return;
  const { armL, armR, legL, legR } = root.userData.limbs;
  const swing = moving ? Math.sin(time * 10 * speed) * 0.45 : Math.sin(time * 2) * 0.05;
  armL.rotation.x = swing;
  armR.rotation.x = -swing;
  legL.rotation.x = -swing * 0.8;
  legR.rotation.x = swing * 0.8;
  // Bob only decorative limbs/hat — never overwrite root world Y (physics owns that).
  const bob = Math.sin(time * (moving ? 12 : 2.2)) * (moving ? 0.03 : 0.012);
  armL.position.y = 0.12 + bob;
  armR.position.y = 0.12 + bob;
  if (root.userData.hat) root.userData.hat.position.y = 1.08 + bob * 0.5;
  if (root.userData.hat?.userData?.spin) {
    root.userData.hat.userData.spin.rotation.y += 0.25;
  }
  if (root.userData.aura) {
    const s = 1.55 + Math.sin(time * 3) * 0.08;
    root.userData.aura.scale.setScalar(s);
  }
}

export function decoratePlatformMesh(mesh, type, w, d, h, colorHex) {
  const group = new THREE.Group();
  group.add(mesh);

  const baseColor = new THREE.Color(colorHex).multiplyScalar(0.42);
  mesh.material.color.copy(baseColor);
  mesh.material.roughness = type === 'trampoline' || type === 'boost' ? 0.28 : 0.62;
  mesh.material.metalness = type === 'spinner' ? 0.4 : 0.06;

  const top = new THREE.Mesh(
    box,
    mat(colorHex, {
      roughness: type === 'finish' ? 0.2 : 0.35,
      metalness: type === 'finish' ? 0.35 : 0.12,
      emissive: type === 'trampoline' || type === 'boost' || type === 'finish' ? colorHex : 0x000000,
      emissiveIntensity: type === 'trampoline' || type === 'boost' ? 0.22 : type === 'finish' ? 0.12 : 0,
    }),
  );
  top.scale.set(w * 0.98, Math.max(0.12, h * 0.22), d * 0.98);
  top.position.y = h * 0.42;
  top.castShadow = true;
  top.receiveShadow = true;
  group.add(top);

  const edge = new THREE.Mesh(
    box,
    mat(0xffffff, {
      roughness: 0.25,
      metalness: 0.35,
      emissive: colorHex,
      emissiveIntensity: 0.16,
      transparent: true,
      opacity: 0.85,
    }),
  );
  edge.scale.set(w * 1.02, Math.max(0.06, h * 0.1), d * 1.02);
  edge.position.y = h * 0.52;
  group.add(edge);

  if (type === 'trampoline') {
    const pad = new THREE.Mesh(cyl, mat(0xfff3b0, { emissive: 0xffe27a, emissiveIntensity: 0.4, roughness: 0.3 }));
    pad.scale.set(Math.min(w, d) * 0.7, h * 0.28, Math.min(w, d) * 0.7);
    pad.position.y = h * 0.58;
    group.add(pad);
  }

  if (type === 'boost') {
    const arrow = new THREE.Mesh(cone, mat(0xffffff, { emissive: 0x7af0ff, emissiveIntensity: 0.55 }));
    arrow.scale.set(0.45, 0.65, 0.45);
    arrow.position.y = h * 0.95;
    group.add(arrow);
    group.userData.spinPart = arrow;
  }

  if (type === 'moving' || type === 'spinner') {
    for (const sx of [-1, 1]) {
      const bolt = new THREE.Mesh(cyl, mat(0x1a2433, { metalness: 0.55, roughness: 0.35 }));
      bolt.scale.set(0.22, h * 1.15, 0.22);
      bolt.position.set(sx * w * 0.4, 0, 0);
      group.add(bolt);
    }
  }

  if (type === 'disappearing') {
    const warn = new THREE.Mesh(
      box,
      mat(0xff7ad9, { emissive: 0xff7ad9, emissiveIntensity: 0.25, transparent: true, opacity: 0.55 }),
    );
    warn.scale.set(w * 0.35, 0.05, d * 0.35);
    warn.position.y = h * 0.58;
    group.add(warn);
  }

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(Math.max(w, d) * 0.55, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -h * 0.55;
  shadow.scale.set(w / Math.max(w, d) * 1.05, d / Math.max(w, d) * 1.05, 1);
  group.add(shadow);

  return group;
}

export function createCrateMesh() {
  const root = new THREE.Group();
  const body = new THREE.Mesh(box, mat(0xffe27a, { emissive: 0xffc94a, emissiveIntensity: 0.55, metalness: 0.35 }));
  body.scale.set(1.05, 1.05, 1.05);
  body.castShadow = true;
  const band = new THREE.Mesh(box, mat(0xff9a3c, { metalness: 0.5 }));
  band.scale.set(1.15, 0.22, 1.15);
  const gem = new THREE.Mesh(cone, mat(0xffffff, { emissive: 0xffe27a, emissiveIntensity: 0.8 }));
  gem.scale.set(0.42, 0.55, 0.42);
  gem.position.y = 0.9;
  root.add(body, band, gem);
  root.userData.spin = gem;
  return root;
}

export function createGemMesh() {
  const root = new THREE.Group();
  const g = new THREE.Mesh(
    cone,
    mat(0x7af0ff, { emissive: 0x3db8ff, emissiveIntensity: 0.85, metalness: 0.45, roughness: 0.2 }),
  );
  g.scale.set(0.65, 1.05, 0.65);
  g.castShadow = true;
  root.add(g);
  root.userData.spin = g;
  return root;
}

export function disposeObject3D(obj) {
  obj.traverse((child) => {
    if (child.isMesh) {
      if (child.geometry && !isSharedGeometry(child.geometry)) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    }
  });
}
