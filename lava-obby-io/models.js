import * as THREE from 'three';

const box = new THREE.BoxGeometry(1, 1, 1);
const sphere = new THREE.SphereGeometry(0.5, 10, 10);
const cone = new THREE.ConeGeometry(0.45, 0.7, 8);
const torus = new THREE.TorusGeometry(0.42, 0.06, 8, 16);

/** Module-level primitives — never dispose these from Level/character cleanup. */
export const SHARED_GEOMETRIES = new Set([box, sphere, cone, torus]);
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

function addShadowDisc(parent, y = -0.48, scale = 1.1) {
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.55 * scale, 16),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.28,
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
  const bodyMat = mat(color);
  const dark = mat(color.clone().multiplyScalar(0.72));
  const light = mat(0xffffff, { roughness: 0.3 });

  const torso = new THREE.Mesh(box, bodyMat);
  torso.scale.set(0.78, 0.72, 0.52);
  torso.position.y = 0.05;
  torso.castShadow = true;
  root.add(torso);

  const head = new THREE.Mesh(box, bodyMat);
  head.scale.set(0.58, 0.5, 0.52);
  head.position.y = 0.72;
  head.castShadow = true;
  root.add(head);

  if (detailed) {
    const eyeL = new THREE.Mesh(box, light);
    eyeL.scale.set(0.12, 0.12, 0.08);
    eyeL.position.set(-0.14, 0.76, 0.28);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.14;
    root.add(eyeL, eyeR);

    const pupilL = new THREE.Mesh(box, mat(0x111827));
    pupilL.scale.set(0.06, 0.06, 0.05);
    pupilL.position.set(-0.14, 0.76, 0.33);
    const pupilR = pupilL.clone();
    pupilR.position.x = 0.14;
    root.add(pupilL, pupilR);

    const armL = new THREE.Mesh(box, dark);
    armL.scale.set(0.22, 0.5, 0.22);
    armL.position.set(-0.55, 0.05, 0);
    armL.castShadow = true;
    const armR = armL.clone();
    armR.position.x = 0.55;
    root.add(armL, armR);

    const legL = new THREE.Mesh(box, dark);
    legL.scale.set(0.24, 0.38, 0.28);
    legL.position.set(-0.2, -0.5, 0);
    legL.castShadow = true;
    const legR = legL.clone();
    legR.position.x = 0.2;
    root.add(legL, legR);

    const pack = new THREE.Mesh(box, dark);
    pack.scale.set(0.42, 0.36, 0.18);
    pack.position.set(0, 0.1, -0.35);
    root.add(pack);

    root.userData.limbs = { armL, armR, legL, legR };
  }

  const hatMesh = buildHat(hat);
  if (hatMesh) {
    hatMesh.position.y = 1.05;
    root.add(hatMesh);
    root.userData.hat = hatMesh;
  }

  if (aura?.color) {
    const auraMesh = new THREE.Mesh(
      sphere,
      mat(aura.color, {
        transparent: true,
        opacity: 0.22,
        emissive: aura.color,
        emissiveIntensity: 0.55,
        roughness: 1,
        metalness: 0,
      }),
    );
    auraMesh.scale.setScalar(1.55);
    auraMesh.position.y = 0.15;
    root.add(auraMesh);
    root.userData.aura = auraMesh;
  }

  addShadowDisc(root);
  root.userData.bodyMat = bodyMat;
  root.userData.materials = [bodyMat, dark, light];
  return root;
}

function buildHat(hat) {
  if (!hat || hat.shape === 'none' || !hat.color) return null;
  const group = new THREE.Group();
  const m = mat(hat.color, { metalness: 0.25, roughness: 0.35 });
  switch (hat.shape) {
    case 'cap': {
      const brim = new THREE.Mesh(box, m);
      brim.scale.set(0.85, 0.08, 0.7);
      const top = new THREE.Mesh(box, m);
      top.scale.set(0.55, 0.28, 0.55);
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
      const band = new THREE.Mesh(box, m);
      band.scale.set(0.7, 0.14, 0.7);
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
  armL.position.y = 0.05 + bob;
  armR.position.y = 0.05 + bob;
  if (root.userData.hat) root.userData.hat.position.y = 1.05 + bob * 0.5;
  if (root.userData.hat?.userData?.spin) {
    root.userData.hat.userData.spin.rotation.y += 0.25;
  }
  if (root.userData.aura) {
    const s = 1.5 + Math.sin(time * 3) * 0.08;
    root.userData.aura.scale.setScalar(s);
  }
}

export function decoratePlatformMesh(mesh, type, w, d, h, colorHex) {
  const group = new THREE.Group();
  group.add(mesh);

  const rim = new THREE.Mesh(
    box,
    mat(0xffffff, { roughness: 0.3, metalness: 0.2, emissive: colorHex, emissiveIntensity: 0.08 }),
  );
  rim.scale.set(w * 1.02, h * 0.18, d * 1.02);
  rim.position.y = h * 0.42;
  group.add(rim);

  if (type === 'trampoline') {
    const pad = new THREE.Mesh(box, mat(0xfff3b0, { emissive: 0xffe27a, emissiveIntensity: 0.35 }));
    pad.scale.set(w * 0.72, h * 0.35, d * 0.72);
    pad.position.y = h * 0.55;
    group.add(pad);
  }

  if (type === 'boost') {
    const arrow = new THREE.Mesh(cone, mat(0xffffff, { emissive: 0x7af0ff, emissiveIntensity: 0.5 }));
    arrow.scale.set(0.5, 0.7, 0.5);
    arrow.position.y = h * 0.9;
    group.add(arrow);
    group.userData.spinPart = arrow;
  }

  if (type === 'moving' || type === 'spinner') {
    for (const sx of [-1, 1]) {
      const bolt = new THREE.Mesh(box, mat(0x334155, { metalness: 0.5 }));
      bolt.scale.set(0.18, h * 1.2, 0.18);
      bolt.position.set(sx * w * 0.42, 0, 0);
      group.add(bolt);
    }
  }

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.15, d * 1.15),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -h * 0.55;
  group.add(shadow);

  return group;
}

export function createCrateMesh() {
  const root = new THREE.Group();
  const body = new THREE.Mesh(box, mat(0xffe27a, { emissive: 0xffc94a, emissiveIntensity: 0.55, metalness: 0.35 }));
  body.scale.set(1.1, 1.1, 1.1);
  body.castShadow = true;
  const band = new THREE.Mesh(box, mat(0xff9a3c, { metalness: 0.5 }));
  band.scale.set(1.2, 0.25, 1.2);
  const gem = new THREE.Mesh(cone, mat(0xffffff, { emissive: 0xffe27a, emissiveIntensity: 0.8 }));
  gem.scale.set(0.45, 0.6, 0.45);
  gem.position.y = 0.95;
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
  g.scale.set(0.7, 1.1, 0.7);
  g.castShadow = true;
  root.add(g);
  root.userData.spin = g;
  return root;
}

export function disposeObject3D(obj) {
  obj.traverse((child) => {
    if (child.isMesh) {
      if (child.geometry && child.geometry !== box && child.geometry !== sphere
        && child.geometry !== cone && child.geometry !== torus) {
        // shared primitives kept
      }
      if (child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          if (m && !m.userData?.shared) m.dispose?.();
        });
      }
    }
  });
}
