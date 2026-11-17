import * as THREE from 'three';

/** @typedef {'common'|'uncommon'|'rare'|'epic'|'legendary'|'mythic'} RarityId */

export const RARITIES = {
  common: {
    id: 'common',
    label: 'Common',
    color: '#9aa7b0',
    weight: 48,
    valueMul: 1,
    incomeMul: 0.35,
  },
  uncommon: {
    id: 'uncommon',
    label: 'Uncommon',
    color: '#4ade80',
    weight: 26,
    valueMul: 2.2,
    incomeMul: 0.7,
  },
  rare: {
    id: 'rare',
    label: 'Rare',
    color: '#38bdf8',
    weight: 14,
    valueMul: 4.5,
    incomeMul: 1.4,
  },
  epic: {
    id: 'epic',
    label: 'Epic',
    color: '#c084fc',
    weight: 7,
    valueMul: 9,
    incomeMul: 2.8,
  },
  legendary: {
    id: 'legendary',
    label: 'Legendary',
    color: '#fbbf24',
    weight: 3.5,
    valueMul: 18,
    incomeMul: 5.5,
  },
  mythic: {
    id: 'mythic',
    label: 'Mythic',
    color: '#fb7185',
    weight: 1.5,
    valueMul: 36,
    incomeMul: 10,
  },
};

const mat = (color, opts = {}) =>
  new THREE.MeshStandardMaterial({
    color,
    metalness: opts.metalness ?? 0.35,
    roughness: opts.roughness ?? 0.45,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });

function box(w, h, d, color, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cyl(rTop, rBot, h, color, opts, radial = 12) {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBot, h, radial),
    mat(color, opts)
  );
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function sphere(r, color, opts, seg = 14) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg), mat(color, opts));
  m.castShadow = true;
  return m;
}

function cone(r, h, color, opts, radial = 10) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, radial), mat(color, opts));
  m.castShadow = true;
  return m;
}

function contactShadow(radius = 0.45, opacity = 0.32) {
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 18),
    new THREE.MeshBasicMaterial({
      color: '#000000',
      transparent: true,
      opacity,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  shadow.receiveShadow = false;
  shadow.castShadow = false;
  return shadow;
}

function group(...parts) {
  const g = new THREE.Group();
  parts.forEach((p) => {
    if (Array.isArray(p)) {
      const [mesh, x, y, z, rx = 0, ry = 0, rz = 0] = p;
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      g.add(mesh);
    } else {
      g.add(p);
    }
  });
  return g;
}

/** Soft ground blob + optional spinning detail for richer silhouettes */
function dressItem(root, opts = {}) {
  root.add(contactShadow(opts.shadowR ?? 0.48, opts.shadowOpacity ?? 0.3));
  root.userData.bobAmp = opts.bobAmp ?? 0.035;
  root.userData.spinY = opts.spinY ?? 0;
  return root;
}

/** Generators return THREE.Group rooted at y≈0 */
const BUILDERS = {
  gold_bar: () =>
    group(
      [box(1.2, 0.28, 0.55, '#d4a017', { metalness: 0.9, roughness: 0.25 }), 0, 0.14, 0],
      [box(1.05, 0.08, 0.42, '#f5d76e', { metalness: 0.95, roughness: 0.2 }), 0, 0.32, 0]
    ),

  retro_console: () =>
    group(
      [box(1.1, 0.35, 0.7, '#2d3740'), 0, 0.18, 0],
      [box(0.9, 0.08, 0.55, '#111'), 0, 0.38, 0],
      [cyl(0.08, 0.08, 0.12, '#e85d5d', {}, 10), -0.3, 0.42, 0.22],
      [cyl(0.08, 0.08, 0.12, '#3dd6c3', {}, 10), -0.1, 0.42, 0.22]
    ),

  katana: () =>
    group(
      [box(0.08, 1.5, 0.04, '#cfd8dc', { metalness: 0.95, roughness: 0.15 }), 0, 0.85, 0],
      [box(0.14, 0.12, 0.18, '#222'), 0, 0.12, 0],
      [cyl(0.05, 0.05, 0.35, '#8b4513', { roughness: 0.7 }, 8), 0, -0.1, 0],
      [sphere(0.07, '#f0a54a', { metalness: 0.8 }), 0, -0.3, 0]
    ),

  mini_robot: () =>
    group(
      [box(0.55, 0.5, 0.4, '#7a8b99', { metalness: 0.7 }), 0, 0.55, 0],
      [box(0.35, 0.28, 0.3, '#5c6b75', { metalness: 0.7 }), 0, 0.95, 0],
      [sphere(0.06, '#3dd6c3', { emissive: '#3dd6c3', emissiveIntensity: 0.6 }), -0.1, 0.98, 0.16],
      [sphere(0.06, '#3dd6c3', { emissive: '#3dd6c3', emissiveIntensity: 0.6 }), 0.1, 0.98, 0.16],
      [box(0.18, 0.35, 0.12, '#5c6b75'), -0.4, 0.5, 0],
      [box(0.18, 0.35, 0.12, '#5c6b75'), 0.4, 0.5, 0]
    ),

  crown: () =>
    group(
      [cyl(0.55, 0.65, 0.28, '#f5d76e', { metalness: 0.9, roughness: 0.3 }, 8), 0, 0.2, 0],
      [cone(0.12, 0.28, '#f5d76e', { metalness: 0.9 }, 6), -0.35, 0.45, 0],
      [cone(0.12, 0.35, '#f5d76e', { metalness: 0.9 }, 6), 0, 0.5, 0],
      [cone(0.12, 0.28, '#f5d76e', { metalness: 0.9 }, 6), 0.35, 0.45, 0],
      [sphere(0.08, '#e85d5d', { metalness: 0.4 }), 0, 0.68, 0]
    ),

  supercar: () =>
    group(
      [box(1.4, 0.28, 0.65, '#e85d5d', { metalness: 0.75, roughness: 0.3 }), 0, 0.28, 0],
      [box(0.7, 0.22, 0.55, '#222', { metalness: 0.5 }), -0.05, 0.48, 0],
      [cyl(0.14, 0.14, 0.12, '#111', {}, 12), -0.45, 0.14, 0.35, 0, 0, Math.PI / 2],
      [cyl(0.14, 0.14, 0.12, '#111', {}, 12), 0.45, 0.14, 0.35, 0, 0, Math.PI / 2],
      [cyl(0.14, 0.14, 0.12, '#111', {}, 12), -0.45, 0.14, -0.35, 0, 0, Math.PI / 2],
      [cyl(0.14, 0.14, 0.12, '#111', {}, 12), 0.45, 0.14, -0.35, 0, 0, Math.PI / 2]
    ),

  crypto_farm: () =>
    group(
      [box(1.0, 0.45, 0.55, '#1a2330'), 0, 0.28, 0],
      [box(0.85, 0.08, 0.08, '#3dd6c3', { emissive: '#3dd6c3', emissiveIntensity: 0.8 }), 0, 0.42, 0.22],
      [box(0.85, 0.08, 0.08, '#38bdf8', { emissive: '#38bdf8', emissiveIntensity: 0.6 }), 0, 0.28, 0.22],
      [box(0.2, 0.35, 0.15, '#333'), -0.55, 0.55, 0],
      [box(0.2, 0.35, 0.15, '#333'), 0.55, 0.55, 0]
    ),

  vintage_watch: () =>
    group(
      [cyl(0.35, 0.35, 0.12, '#c0c8d0', { metalness: 0.85 }, 20), 0, 0.2, 0],
      [cyl(0.28, 0.28, 0.04, '#1a2330', {}, 20), 0, 0.28, 0],
      [box(0.04, 0.18, 0.02, '#f0a54a', { metalness: 0.7 }), 0, 0.32, 0.02],
      [box(0.55, 0.08, 0.12, '#8b6914', { roughness: 0.6 }), 0, 0.12, 0]
    ),

  neon_guitar: () =>
    group(
      [box(0.35, 0.7, 0.12, '#222'), 0, 0.4, 0],
      [box(0.12, 1.0, 0.08, '#333'), 0, 1.05, 0],
      [box(0.28, 0.12, 0.1, '#3dd6c3', { emissive: '#3dd6c3', emissiveIntensity: 0.5 }), 0, 1.55, 0],
      [sphere(0.06, '#f0a54a'), -0.08, 0.55, 0.08],
      [sphere(0.06, '#f0a54a'), 0.08, 0.45, 0.08]
    ),

  crystal_shard: () =>
    group(
      [
        cone(0.25, 1.1, '#7ef0df', {
          metalness: 0.2,
          roughness: 0.15,
          emissive: '#3dd6c3',
          emissiveIntensity: 0.35,
        }),
        0,
        0.55,
        0,
      ],
      [cone(0.12, 0.4, '#38bdf8', { emissive: '#38bdf8', emissiveIntensity: 0.4 }), 0.2, 0.35, 0.1]
    ),

  ancient_vase: () =>
    group(
      [cyl(0.22, 0.32, 0.7, '#b87333', { roughness: 0.7 }, 14), 0, 0.4, 0],
      [cyl(0.28, 0.22, 0.18, '#c98a4a', { roughness: 0.65 }, 14), 0, 0.8, 0],
      [box(0.35, 0.06, 0.08, '#f5d76e', { metalness: 0.6 }), 0, 0.45, 0.28]
    ),

  drone: () =>
    group(
      [box(0.5, 0.12, 0.5, '#445566', { metalness: 0.7 }), 0, 0.35, 0],
      [cyl(0.22, 0.22, 0.04, '#888', {}, 12), -0.4, 0.4, -0.4],
      [cyl(0.22, 0.22, 0.04, '#888', {}, 12), 0.4, 0.4, -0.4],
      [cyl(0.22, 0.22, 0.04, '#888', {}, 12), -0.4, 0.4, 0.4],
      [cyl(0.22, 0.22, 0.04, '#888', {}, 12), 0.4, 0.4, 0.4],
      [sphere(0.08, '#e85d5d', { emissive: '#e85d5d', emissiveIntensity: 0.5 }), 0, 0.28, 0.28]
    ),

  trophy: () =>
    group(
      [cyl(0.18, 0.28, 0.45, '#f5d76e', { metalness: 0.9, roughness: 0.25 }, 12), 0, 0.55, 0],
      [box(0.45, 0.12, 0.45, '#8b6914'), 0, 0.1, 0],
      [cyl(0.06, 0.06, 0.25, '#f5d76e', { metalness: 0.9 }, 8), 0, 0.28, 0],
      [sphere(0.1, '#fbbf24', { metalness: 0.85 }), 0, 0.85, 0]
    ),

  potion: () =>
    group(
      [cyl(0.18, 0.25, 0.55, '#6b3fa0', { roughness: 0.3, metalness: 0.1 }, 12), 0, 0.35, 0],
      [cyl(0.1, 0.1, 0.2, '#ddd', { roughness: 0.2 }, 10), 0, 0.7, 0],
      [
        sphere(0.12, '#c084fc', { emissive: '#c084fc', emissiveIntensity: 0.45 }),
        0,
        0.35,
        0.2,
      ]
    ),

  skateboard: () =>
    group(
      [box(1.3, 0.08, 0.35, '#3dd6c3', { roughness: 0.5 }), 0, 0.22, 0],
      [cyl(0.1, 0.1, 0.08, '#222', {}, 10), -0.4, 0.1, 0.18, 0, 0, Math.PI / 2],
      [cyl(0.1, 0.1, 0.08, '#222', {}, 10), -0.4, 0.1, -0.18, 0, 0, Math.PI / 2],
      [cyl(0.1, 0.1, 0.08, '#222', {}, 10), 0.4, 0.1, 0.18, 0, 0, Math.PI / 2],
      [cyl(0.1, 0.1, 0.08, '#222', {}, 10), 0.4, 0.1, -0.18, 0, 0, Math.PI / 2]
    ),

  boombox: () =>
    group(
      [box(1.1, 0.55, 0.4, '#222'), 0, 0.3, 0],
      [cyl(0.18, 0.18, 0.08, '#555', {}, 16), -0.3, 0.32, 0.22, Math.PI / 2, 0, 0],
      [cyl(0.18, 0.18, 0.08, '#555', {}, 16), 0.3, 0.32, 0.22, Math.PI / 2, 0, 0],
      [box(0.25, 0.12, 0.05, '#f0a54a', { emissive: '#f0a54a', emissiveIntensity: 0.3 }), 0, 0.45, 0.2]
    ),

  space_helmet: () =>
    group(
      [sphere(0.45, '#dfe6ee', { metalness: 0.4, roughness: 0.35 }, 18), 0, 0.45, 0],
      [sphere(0.32, '#1a3040', { metalness: 0.2, roughness: 0.1 }, 16), 0, 0.48, 0.28],
      [cyl(0.38, 0.42, 0.12, '#8899aa', { metalness: 0.7 }, 14), 0, 0.12, 0]
    ),

  diamond: () =>
    group(
      [
        new THREE.Mesh(
          new THREE.OctahedronGeometry(0.55, 0),
          mat('#7ef0df', {
            metalness: 0.3,
            roughness: 0.05,
            emissive: '#3dd6c3',
            emissiveIntensity: 0.25,
          })
        ),
        0,
        0.55,
        0,
      ]
    ),

  pizza: () =>
    group(
      [cyl(0.55, 0.55, 0.06, '#f0a54a', { roughness: 0.8 }, 16), 0, 0.08, 0],
      [sphere(0.07, '#e85d5d'), -0.2, 0.14, 0.1],
      [sphere(0.07, '#e85d5d'), 0.15, 0.14, -0.15],
      [sphere(0.07, '#4ade80'), 0.05, 0.14, 0.2]
    ),

  axe: () =>
    group(
      [cyl(0.05, 0.05, 1.2, '#6b4423', { roughness: 0.8 }, 8), 0, 0.65, 0],
      [box(0.55, 0.35, 0.08, '#8899aa', { metalness: 0.85, roughness: 0.25 }), 0.15, 1.15, 0]
    ),

  laptop: () =>
    group(
      [box(1.0, 0.06, 0.65, '#333', { metalness: 0.6 }), 0, 0.08, 0],
      [box(1.0, 0.55, 0.04, '#222', { metalness: 0.5 }), 0, 0.38, -0.3, -0.35, 0, 0],
      [
        box(0.85, 0.42, 0.02, '#3dd6c3', { emissive: '#3dd6c3', emissiveIntensity: 0.35 }),
        0,
        0.4,
        -0.28,
        -0.35,
        0,
        0,
      ]
    ),

  teddy: () =>
    group(
      [sphere(0.32, '#b87333', { roughness: 0.9 }, 12), 0, 0.45, 0],
      [sphere(0.22, '#b87333', { roughness: 0.9 }, 12), 0, 0.85, 0],
      [sphere(0.1, '#b87333', { roughness: 0.9 }, 10), -0.2, 1.0, 0],
      [sphere(0.1, '#b87333', { roughness: 0.9 }, 10), 0.2, 1.0, 0],
      [sphere(0.05, '#222'), -0.08, 0.88, 0.18],
      [sphere(0.05, '#222'), 0.08, 0.88, 0.18]
    ),

  radio: () =>
    group(
      [box(0.8, 0.45, 0.35, '#c45c26', { roughness: 0.55 }), 0, 0.28, 0],
      [cyl(0.02, 0.02, 0.5, '#888', {}, 6), -0.25, 0.7, 0],
      [cyl(0.12, 0.12, 0.05, '#333', {}, 12), 0.2, 0.3, 0.18, Math.PI / 2, 0, 0]
    ),

  boot: () =>
    group(
      [box(0.35, 0.35, 0.7, '#5c3317', { roughness: 0.75 }), 0, 0.25, 0.05],
      [box(0.35, 0.18, 0.35, '#3d2210', { roughness: 0.8 }), 0, 0.12, 0.4]
    ),

  energy_core: () =>
    group(
      [
        sphere(0.28, '#38bdf8', {
          emissive: '#38bdf8',
          emissiveIntensity: 0.7,
          metalness: 0.2,
          roughness: 0.2,
        }),
        0,
        0.4,
        0,
      ],
      [cyl(0.35, 0.35, 0.08, '#556677', { metalness: 0.8 }, 12), 0, 0.12, 0],
      [cyl(0.35, 0.35, 0.08, '#556677', { metalness: 0.8 }, 12), 0, 0.68, 0]
    ),

  shovel: () =>
    group(
      [cyl(0.04, 0.04, 1.1, '#6b4423', {}, 8), 0, 0.7, 0],
      [box(0.35, 0.45, 0.05, '#8899aa', { metalness: 0.8 }), 0, 0.15, 0]
    ),

  camera: () =>
    group(
      [box(0.7, 0.4, 0.35, '#222', { metalness: 0.5 }), 0, 0.3, 0],
      [cyl(0.18, 0.22, 0.25, '#444', { metalness: 0.7 }, 14), 0, 0.3, 0.28, Math.PI / 2, 0, 0],
      [cyl(0.08, 0.08, 0.12, '#888', {}, 10), -0.22, 0.52, 0]
    ),

  coffee: () =>
    group(
      [cyl(0.22, 0.2, 0.4, '#eee', { roughness: 0.4 }, 14), 0, 0.28, 0],
      [cyl(0.18, 0.18, 0.08, '#3d2210', { roughness: 0.8 }, 12), 0, 0.48, 0],
      [box(0.08, 0.2, 0.04, '#ddd'), 0.28, 0.28, 0]
    ),

  rocket: () =>
    group(
      [cyl(0.18, 0.22, 0.9, '#dfe6ee', { metalness: 0.6 }, 12), 0, 0.55, 0],
      [cone(0.18, 0.35, '#e85d5d', { metalness: 0.5 }, 10), 0, 1.15, 0],
      [box(0.08, 0.3, 0.25, '#e85d5d'), -0.22, 0.25, 0],
      [box(0.08, 0.3, 0.25, '#e85d5d'), 0.22, 0.25, 0],
      [
        cone(0.12, 0.25, '#f0a54a', { emissive: '#f0a54a', emissiveIntensity: 0.5 }, 8),
        0,
        0.05,
        0,
        Math.PI,
        0,
        0,
      ]
    ),

  gem_ring: () =>
    group(
      [cyl(0.28, 0.28, 0.08, '#f5d76e', { metalness: 0.95, roughness: 0.2 }, 20), 0, 0.2, 0],
      [
        new THREE.Mesh(
          new THREE.OctahedronGeometry(0.14, 0),
          mat('#fb7185', { emissive: '#fb7185', emissiveIntensity: 0.4, roughness: 0.1 })
        ),
        0,
        0.4,
        0,
      ]
    ),

  arcade: () =>
    group(
      [box(0.7, 1.2, 0.55, '#222'), 0, 0.65, 0],
      [
        box(0.5, 0.35, 0.05, '#38bdf8', { emissive: '#38bdf8', emissiveIntensity: 0.45 }),
        0,
        0.95,
        0.28,
      ],
      [box(0.55, 0.2, 0.35, '#333'), 0, 0.35, 0.1],
      [cyl(0.05, 0.05, 0.12, '#e85d5d', {}, 8), -0.15, 0.48, 0.2],
      [cyl(0.05, 0.05, 0.12, '#3dd6c3', {}, 8), 0.15, 0.48, 0.2]
    ),

  safe_mini: () =>
    group(
      [box(0.7, 0.7, 0.55, '#556677', { metalness: 0.75, roughness: 0.35 }), 0, 0.4, 0],
      [cyl(0.12, 0.12, 0.08, '#f5d76e', { metalness: 0.9 }, 12), 0.15, 0.4, 0.28, Math.PI / 2, 0, 0],
      [box(0.2, 0.08, 0.05, '#333'), -0.15, 0.4, 0.28]
    ),

  lantern: () =>
    group(
      [cyl(0.2, 0.25, 0.45, '#8b6914', { metalness: 0.5 }, 10), 0, 0.35, 0],
      [
        sphere(0.16, '#fbbf24', { emissive: '#f0a54a', emissiveIntensity: 0.7, roughness: 0.3 }),
        0,
        0.4,
        0,
      ],
      [box(0.08, 0.15, 0.08, '#8b6914'), 0, 0.7, 0]
    ),

  basketball: () =>
    group([sphere(0.4, '#f0a54a', { roughness: 0.7 }, 16), 0, 0.4, 0]),

  paint_can: () =>
    group(
      [cyl(0.28, 0.28, 0.5, '#e85d5d', { metalness: 0.4 }, 14), 0, 0.3, 0],
      [cyl(0.3, 0.3, 0.06, '#888', { metalness: 0.7 }, 14), 0, 0.55, 0]
    ),

  // —— Expanded catalog (meta content x3) ——
  hourglass: () =>
    group(
      [cyl(0.22, 0.08, 0.35, '#cfd8dc', { roughness: 0.2 }, 10), 0, 0.55, 0],
      [cyl(0.08, 0.22, 0.35, '#cfd8dc', { roughness: 0.2 }, 10), 0, 0.2, 0],
      [box(0.4, 0.06, 0.4, '#8b6914'), 0, 0.05, 0],
      [box(0.4, 0.06, 0.4, '#8b6914'), 0, 0.75, 0]
    ),
  polaroid: () =>
    group(
      [box(0.7, 0.85, 0.06, '#eee', { roughness: 0.7 }), 0, 0.45, 0],
      [box(0.55, 0.5, 0.04, '#38bdf8', { emissive: '#38bdf8', emissiveIntensity: 0.2 }), 0, 0.52, 0.02]
    ),
  gramophone: () =>
    group(
      [box(0.7, 0.25, 0.55, '#6b4423', { roughness: 0.7 }), 0, 0.15, 0],
      [cyl(0.28, 0.28, 0.06, '#222', {}, 16), 0, 0.35, 0],
      [cone(0.35, 0.45, '#c9a227', { metalness: 0.7 }, 12), 0.25, 0.55, 0, 0, 0, Math.PI / 2]
    ),
  telescope: () =>
    group(
      [cyl(0.1, 0.14, 1.0, '#8899aa', { metalness: 0.7 }, 10), 0, 0.55, 0, 0, 0, 0.4],
      [cyl(0.16, 0.16, 0.12, '#556677', { metalness: 0.8 }, 10), 0, 0.95, 0.15],
      [box(0.5, 0.08, 0.5, '#5c4030'), 0, 0.05, 0]
    ),
  samurai_helm: () =>
    group(
      [sphere(0.35, '#444', { metalness: 0.7 }, 14), 0, 0.4, 0],
      [box(0.7, 0.12, 0.35, '#222'), 0, 0.25, 0.1],
      [cone(0.08, 0.35, '#e85d5d', {}, 6), 0, 0.75, 0]
    ),
  snowboard: () =>
    group(
      [box(1.4, 0.08, 0.28, '#38bdf8', { roughness: 0.4 }), 0, 0.12, 0],
      [box(0.2, 0.06, 0.22, '#222'), -0.25, 0.18, 0],
      [box(0.2, 0.06, 0.22, '#222'), 0.25, 0.18, 0]
    ),
  microscope: () =>
    group(
      [box(0.45, 0.12, 0.45, '#555', { metalness: 0.6 }), 0, 0.08, 0],
      [cyl(0.06, 0.06, 0.7, '#8899aa', { metalness: 0.7 }, 8), 0, 0.5, 0],
      [cyl(0.12, 0.1, 0.2, '#333', {}, 10), 0, 0.85, 0],
      [box(0.25, 0.08, 0.2, '#222'), 0.2, 0.35, 0]
    ),
  cash_stack: () =>
    group(
      [box(0.7, 0.12, 0.35, '#4ade80', { roughness: 0.6 }), 0, 0.1, 0],
      [box(0.7, 0.12, 0.35, '#3d9b5f', { roughness: 0.6 }), 0, 0.22, 0.02],
      [box(0.7, 0.12, 0.35, '#4ade80', { roughness: 0.6 }), 0, 0.34, 0.04]
    ),
  walkie: () =>
    group(
      [box(0.28, 0.55, 0.15, '#3d5c3a'), 0, 0.35, 0],
      [cyl(0.03, 0.03, 0.35, '#888', {}, 6), -0.05, 0.75, 0],
      [box(0.12, 0.08, 0.04, '#f0a54a', { emissive: '#f0a54a', emissiveIntensity: 0.3 }), 0.05, 0.4, 0.08]
    ),
  fishing_rod: () =>
    group(
      [cyl(0.03, 0.02, 1.4, '#8b6914', {}, 6), 0, 0.75, 0],
      [box(0.15, 0.08, 0.08, '#333'), 0, 0.12, 0],
      [sphere(0.05, '#38bdf8'), 0, 1.45, 0]
    ),
  incense: () =>
    group(
      [cyl(0.2, 0.25, 0.2, '#b87333', { roughness: 0.7 }, 10), 0, 0.12, 0],
      [cyl(0.02, 0.02, 0.55, '#eee', {}, 5), 0, 0.45, 0],
      [
        sphere(0.04, '#fbbf24', { emissive: '#f0a54a', emissiveIntensity: 0.6 }),
        0,
        0.75,
        0,
      ]
    ),
  jetpack: () =>
    group(
      [cyl(0.18, 0.2, 0.7, '#556677', { metalness: 0.75 }, 12), -0.2, 0.45, 0],
      [cyl(0.18, 0.2, 0.7, '#556677', { metalness: 0.75 }, 12), 0.2, 0.45, 0],
      [box(0.55, 0.25, 0.15, '#333'), 0, 0.55, 0.15],
      [
        cone(0.12, 0.25, '#f0a54a', { emissive: '#f0a54a', emissiveIntensity: 0.5 }, 8),
        -0.2,
        0.05,
        0,
        Math.PI,
        0,
        0,
      ],
      [
        cone(0.12, 0.25, '#f0a54a', { emissive: '#f0a54a', emissiveIntensity: 0.5 }, 8),
        0.2,
        0.05,
        0,
        Math.PI,
        0,
        0,
      ]
    ),
  hologram_pad: () =>
    group(
      [cyl(0.4, 0.45, 0.1, '#222', { metalness: 0.7 }, 16), 0, 0.08, 0],
      [
        box(0.35, 0.55, 0.04, '#3dd6c3', {
          emissive: '#3dd6c3',
          emissiveIntensity: 0.7,
          roughness: 0.2,
        }),
        0,
        0.45,
        0,
      ]
    ),
  briefcase: () =>
    group(
      [box(0.85, 0.55, 0.28, '#3d2210', { roughness: 0.65 }), 0, 0.3, 0],
      [box(0.25, 0.08, 0.1, '#f5d76e', { metalness: 0.8 }), 0, 0.35, 0.16],
      [box(0.35, 0.06, 0.08, '#222'), 0, 0.6, 0]
    ),
  boxing_glove: () =>
    group(
      [sphere(0.32, '#e85d5d', { roughness: 0.7 }, 12), 0, 0.35, 0.1],
      [cyl(0.14, 0.16, 0.35, '#c45c26', { roughness: 0.7 }, 10), 0, 0.2, -0.2]
    ),
  vinyl: () =>
    group(
      [cyl(0.5, 0.5, 0.04, '#111', {}, 24), 0, 0.08, 0],
      [cyl(0.12, 0.12, 0.05, '#f0a54a', {}, 12), 0, 0.1, 0],
      [cyl(0.02, 0.02, 0.08, '#888', {}, 6), 0, 0.14, 0]
    ),
  neon_sign: () =>
    group(
      [box(0.9, 0.45, 0.08, '#222'), 0, 0.35, 0],
      [
        box(0.7, 0.12, 0.04, '#fb7185', { emissive: '#fb7185', emissiveIntensity: 0.8 }),
        0,
        0.4,
        0.05,
      ]
    ),
  hoverboard: () =>
    group(
      [box(1.2, 0.1, 0.35, '#1a3048', { metalness: 0.6 }), 0, 0.2, 0],
      [
        box(0.9, 0.04, 0.08, '#3dd6c3', { emissive: '#3dd6c3', emissiveIntensity: 0.6 }),
        0,
        0.12,
        0.18,
      ],
      [
        box(0.9, 0.04, 0.08, '#3dd6c3', { emissive: '#3dd6c3', emissiveIntensity: 0.6 }),
        0,
        0.12,
        -0.18,
      ]
    ),
  treasure_map: () =>
    group(
      [box(0.7, 0.02, 0.9, '#e8d5a3', { roughness: 0.9 }), 0, 0.08, 0],
      [sphere(0.05, '#e85d5d'), 0.15, 0.12, -0.1],
      [box(0.25, 0.015, 0.015, '#5c4030'), -0.1, 0.1, 0.2]
    ),
  egyptian_cat: () =>
    group(
      [box(0.35, 0.55, 0.3, '#c9a227', { metalness: 0.7, roughness: 0.35 }), 0, 0.4, 0],
      [sphere(0.18, '#c9a227', { metalness: 0.7 }, 10), 0, 0.8, 0],
      [cone(0.06, 0.18, '#c9a227', { metalness: 0.7 }, 6), -0.12, 0.95, 0],
      [cone(0.06, 0.18, '#c9a227', { metalness: 0.7 }, 6), 0.12, 0.95, 0]
    ),
  plasma_sword: () =>
    group(
      [cyl(0.05, 0.05, 0.35, '#555', { metalness: 0.8 }, 8), 0, 0.2, 0],
      [
        cyl(0.04, 0.04, 1.1, '#38bdf8', {
          emissive: '#38bdf8',
          emissiveIntensity: 0.85,
          roughness: 0.2,
        }, 8),
        0,
        0.95,
        0,
      ],
      [box(0.18, 0.08, 0.08, '#f5d76e', { metalness: 0.9 }), 0, 0.4, 0]
    ),
  antique_key: () =>
    group(
      [cyl(0.14, 0.14, 0.06, '#f5d76e', { metalness: 0.9 }, 12), 0, 0.7, 0],
      [cyl(0.04, 0.04, 0.7, '#f5d76e', { metalness: 0.9 }, 6), 0, 0.35, 0],
      [box(0.18, 0.12, 0.04, '#f5d76e', { metalness: 0.9 }), 0.08, 0.1, 0]
    ),
  soda_can: () =>
    group(
      [cyl(0.16, 0.16, 0.5, '#e85d5d', { metalness: 0.5 }, 14), 0, 0.3, 0],
      [cyl(0.14, 0.14, 0.04, '#ddd', { metalness: 0.7 }, 12), 0, 0.55, 0]
    ),
  mecha_fist: () =>
    group(
      [box(0.45, 0.4, 0.5, '#7a8b99', { metalness: 0.75 }), 0, 0.35, 0],
      [box(0.12, 0.28, 0.12, '#5c6b75'), -0.2, 0.55, 0.15],
      [box(0.12, 0.28, 0.12, '#5c6b75'), 0, 0.58, 0.18],
      [box(0.12, 0.28, 0.12, '#5c6b75'), 0.2, 0.55, 0.15],
      [
        box(0.2, 0.08, 0.08, '#e85d5d', { emissive: '#e85d5d', emissiveIntensity: 0.4 }),
        0,
        0.35,
        0.28,
      ]
    ),
  origami_crane: () =>
    group(
      [cone(0.25, 0.15, '#eee', { roughness: 0.5 }, 4), 0, 0.25, 0],
      [box(0.55, 0.04, 0.2, '#ddd'), 0, 0.28, 0],
      [cone(0.08, 0.25, '#eee', {}, 4), 0.25, 0.4, 0]
    ),
  crystal_skull: () =>
    group(
      [
        sphere(0.32, '#7ef0df', {
          roughness: 0.15,
          metalness: 0.2,
          emissive: '#3dd6c3',
          emissiveIntensity: 0.25,
        }, 14),
        0,
        0.45,
        0,
      ],
      [box(0.08, 0.08, 0.04, '#111'), -0.1, 0.5, 0.28],
      [box(0.08, 0.08, 0.04, '#111'), 0.1, 0.5, 0.28]
    ),
  rc_car: () =>
    group(
      [box(0.9, 0.22, 0.5, '#38bdf8', { metalness: 0.5 }), 0, 0.25, 0],
      [box(0.4, 0.15, 0.4, '#222'), 0, 0.4, 0],
      [cyl(0.12, 0.12, 0.08, '#111', {}, 10), -0.3, 0.12, 0.28, 0, 0, Math.PI / 2],
      [cyl(0.12, 0.12, 0.08, '#111', {}, 10), 0.3, 0.12, 0.28, 0, 0, Math.PI / 2],
      [cyl(0.12, 0.12, 0.08, '#111', {}, 10), -0.3, 0.12, -0.28, 0, 0, Math.PI / 2],
      [cyl(0.12, 0.12, 0.08, '#111', {}, 10), 0.3, 0.12, -0.28, 0, 0, Math.PI / 2]
    ),
  potion_blue: () =>
    group(
      [cyl(0.16, 0.22, 0.5, '#1e3a5f', { roughness: 0.25 }, 12), 0, 0.35, 0],
      [cyl(0.08, 0.08, 0.18, '#ccc', {}, 8), 0, 0.7, 0],
      [
        sphere(0.1, '#38bdf8', { emissive: '#38bdf8', emissiveIntensity: 0.5 }),
        0,
        0.35,
        0.18,
      ]
    ),
  tarot_deck: () =>
    group(
      [box(0.4, 0.55, 0.12, '#4a2060', { roughness: 0.5 }), 0, 0.35, 0],
      [box(0.28, 0.35, 0.02, '#f5d76e', { metalness: 0.4 }), 0, 0.38, 0.07]
    ),
  satellite: () =>
    group(
      [box(0.35, 0.35, 0.35, '#cfd8dc', { metalness: 0.7 }), 0, 0.45, 0],
      [box(0.7, 0.02, 0.35, '#38bdf8', { emissive: '#38bdf8', emissiveIntensity: 0.35 }), -0.55, 0.45, 0],
      [box(0.7, 0.02, 0.35, '#38bdf8', { emissive: '#38bdf8', emissiveIntensity: 0.35 }), 0.55, 0.45, 0],
      [cyl(0.05, 0.05, 0.4, '#888', {}, 6), 0, 0.8, 0]
    ),
  sushi: () =>
    group(
      [cyl(0.2, 0.2, 0.25, '#f5f0e6', { roughness: 0.7 }, 12), 0, 0.2, 0],
      [cyl(0.12, 0.12, 0.08, '#e85d5d', {}, 10), 0, 0.35, 0],
      [box(0.35, 0.02, 0.35, '#2a4a28', { roughness: 0.8 }), 0, 0.05, 0]
    ),
  phoenix_feather: () =>
    group(
      [
        box(0.15, 1.0, 0.04, '#f0a54a', {
          emissive: '#f0a54a',
          emissiveIntensity: 0.45,
          roughness: 0.4,
        }),
        0,
        0.55,
        0,
      ],
      [box(0.35, 0.08, 0.03, '#e85d5d', { emissive: '#e85d5d', emissiveIntensity: 0.3 }), 0.15, 0.7, 0],
      [box(0.28, 0.08, 0.03, '#fb7185', { emissive: '#fb7185', emissiveIntensity: 0.3 }), -0.12, 0.55, 0]
    ),
  timepiece: () =>
    group(
      [cyl(0.32, 0.32, 0.14, '#c0c8d0', { metalness: 0.9 }, 18), 0, 0.25, 0],
      [cyl(0.26, 0.26, 0.04, '#1a2330', {}, 18), 0, 0.34, 0],
      [box(0.03, 0.16, 0.02, '#f5d76e', { metalness: 0.8 }), 0, 0.38, 0.02],
      [box(0.55, 0.1, 0.12, '#222', { metalness: 0.5 }), 0, 0.12, 0]
    ),
  dragon_egg: () =>
    group(
      [
        sphere(0.4, '#c084fc', {
          emissive: '#c084fc',
          emissiveIntensity: 0.35,
          roughness: 0.35,
        }, 14),
        0,
        0.45,
        0,
      ],
      [box(0.08, 0.12, 0.08, '#f5d76e', { metalness: 0.7 }), 0, 0.75, 0.15]
    ),
  ammo_crate: () =>
    group(
      [box(0.7, 0.45, 0.5, '#3d5c3a', { roughness: 0.7 }), 0, 0.25, 0],
      [box(0.75, 0.08, 0.55, '#2a3d28'), 0, 0.5, 0],
      [box(0.3, 0.08, 0.04, '#f0a54a'), 0, 0.3, 0.28]
    ),
  magic_tome: () =>
    group(
      [box(0.55, 0.7, 0.18, '#4a2060', { roughness: 0.55 }), 0, 0.4, 0],
      [box(0.08, 0.7, 0.2, '#f5d76e', { metalness: 0.5 }), -0.28, 0.4, 0],
      [
        sphere(0.08, '#c084fc', { emissive: '#c084fc', emissiveIntensity: 0.5 }),
        0.05,
        0.45,
        0.12,
      ]
    ),
  steampunk_watch: () =>
    group(
      [cyl(0.3, 0.3, 0.14, '#b87333', { metalness: 0.85 }, 16), 0, 0.25, 0],
      [cyl(0.08, 0.08, 0.1, '#888', { metalness: 0.7 }, 8), 0.2, 0.35, 0],
      [cyl(0.05, 0.05, 0.08, '#888', { metalness: 0.7 }, 8), -0.15, 0.38, 0.1]
    ),
  ice_shard: () =>
    group(
      [
        cone(0.2, 1.0, '#a5f3fc', {
          roughness: 0.1,
          metalness: 0.2,
          emissive: '#38bdf8',
          emissiveIntensity: 0.3,
        }),
        0,
        0.55,
        0,
      ],
      [cone(0.1, 0.4, '#e0f2fe', { emissive: '#7dd3fc', emissiveIntensity: 0.25 }), 0.15, 0.3, 0.1]
    ),
  banana: () =>
    group(
      [cyl(0.08, 0.1, 0.7, '#fbbf24', { roughness: 0.6 }, 8), 0, 0.4, 0, 0, 0, 0.5],
      [sphere(0.08, '#3d2210', { roughness: 0.8 }), 0, 0.75, 0.15]
    ),
  ufo: () =>
    group(
      [cyl(0.55, 0.55, 0.12, '#cfd8dc', { metalness: 0.8 }, 20), 0, 0.35, 0],
      [
        sphere(0.22, '#3dd6c3', { emissive: '#3dd6c3', emissiveIntensity: 0.5, roughness: 0.2 }, 12),
        0,
        0.48,
        0,
      ],
      [
        cyl(0.08, 0.08, 0.06, '#f0a54a', { emissive: '#f0a54a', emissiveIntensity: 0.6 }, 8),
        0,
        0.25,
        0,
      ]
    ),
  knight_shield: () =>
    group(
      [box(0.7, 0.9, 0.1, '#556677', { metalness: 0.7 }), 0, 0.5, 0],
      [box(0.15, 0.7, 0.04, '#e85d5d', { metalness: 0.4 }), 0, 0.5, 0.06],
      [box(0.5, 0.15, 0.04, '#e85d5d', { metalness: 0.4 }), 0, 0.55, 0.06]
    ),
  popcorn: () =>
    group(
      [cyl(0.25, 0.3, 0.55, '#e85d5d', { roughness: 0.6 }, 12), 0, 0.35, 0],
      [sphere(0.1, '#f5f0e6', { roughness: 0.8 }), -0.08, 0.65, 0.05],
      [sphere(0.1, '#f5f0e6', { roughness: 0.8 }), 0.1, 0.7, -0.05],
      [sphere(0.08, '#f5f0e6', { roughness: 0.8 }), 0, 0.75, 0.08]
    ),
  cyber_mask: () =>
    group(
      [box(0.55, 0.35, 0.25, '#1a3048', { metalness: 0.7 }), 0, 0.4, 0],
      [
        box(0.4, 0.08, 0.04, '#3dd6c3', { emissive: '#3dd6c3', emissiveIntensity: 0.7 }),
        0,
        0.42,
        0.14,
      ],
      [cyl(0.04, 0.04, 0.2, '#888', {}, 6), -0.2, 0.55, 0]
    ),
  fossil: () =>
    group(
      [box(0.7, 0.15, 0.5, '#c4a574', { roughness: 0.85 }), 0, 0.12, 0],
      [cyl(0.08, 0.06, 0.45, '#e8d5a3', { roughness: 0.7 }, 8), 0, 0.22, 0, 0, 0, Math.PI / 2]
    ),
  laser_cat: () =>
    group(
      [sphere(0.28, '#f0a54a', { roughness: 0.6 }, 12), 0, 0.4, 0],
      [sphere(0.18, '#f0a54a', { roughness: 0.6 }, 10), 0, 0.7, 0],
      [
        sphere(0.05, '#e85d5d', { emissive: '#e85d5d', emissiveIntensity: 0.8 }),
        -0.07,
        0.72,
        0.15,
      ],
      [
        sphere(0.05, '#38bdf8', { emissive: '#38bdf8', emissiveIntensity: 0.8 }),
        0.07,
        0.72,
        0.15,
      ]
    ),
  gold_nugget: () =>
    group([
      new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.35, 0),
        mat('#f5d76e', { metalness: 0.95, roughness: 0.25 })
      ),
      0,
      0.4,
      0,
    ]),
  crystal_heart: () =>
    group(
      [
        sphere(0.22, '#fb7185', {
          emissive: '#fb7185',
          emissiveIntensity: 0.4,
          roughness: 0.2,
        }, 12),
        -0.12,
        0.45,
        0,
      ],
      [
        sphere(0.22, '#fb7185', {
          emissive: '#fb7185',
          emissiveIntensity: 0.4,
          roughness: 0.2,
        }, 12),
        0.12,
        0.45,
        0,
      ],
      [
        cone(0.28, 0.4, '#fb7185', { emissive: '#fb7185', emissiveIntensity: 0.35 }, 4),
        0,
        0.2,
        0,
        Math.PI,
        0,
        0,
      ]
    ),
  pirate_hat: () =>
    group(
      [cyl(0.45, 0.35, 0.2, '#1a1208', { roughness: 0.8 }, 12), 0, 0.25, 0],
      [box(0.7, 0.08, 0.55, '#1a1208', { roughness: 0.8 }), 0, 0.15, 0.05],
      [box(0.25, 0.12, 0.04, '#e85d5d'), 0, 0.35, 0.2]
    ),
  soda_gun: () =>
    group(
      [box(0.7, 0.22, 0.18, '#38bdf8', { metalness: 0.5 }), 0, 0.35, 0],
      [box(0.15, 0.35, 0.12, '#222'), -0.15, 0.2, 0],
      [cyl(0.06, 0.06, 0.35, '#8899aa', { metalness: 0.7 }, 8), 0.4, 0.35, 0, 0, 0, Math.PI / 2]
    ),
  moon_rock: () =>
    group([
      new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.4, 0),
        mat('#9aa7b0', { roughness: 0.9, metalness: 0.1 })
      ),
      0,
      0.4,
      0,
    ]),
  disco_ball: () =>
    group([
      sphere(0.4, '#e8f4f2', { metalness: 0.95, roughness: 0.15, emissive: '#3dd6c3', emissiveIntensity: 0.15 }, 16),
      0,
      0.5,
      0,
    ]),
};

/**
 * Item catalog — extend freely by appending entries.
 * baseValue is sell price at Common; rarity multiplies it.
 */
export const ITEM_DEFS = [
  { id: 'gold_bar', name: 'Золотой слиток', builder: 'gold_bar', baseValue: 45, rarityBias: 'uncommon' },
  { id: 'retro_console', name: 'Ретро-консоль', builder: 'retro_console', baseValue: 55, rarityBias: 'rare' },
  { id: 'katana', name: 'Катана', builder: 'katana', baseValue: 70, rarityBias: 'rare' },
  { id: 'mini_robot', name: 'Мини-робот', builder: 'mini_robot', baseValue: 80, rarityBias: 'epic' },
  { id: 'crown', name: 'Корона', builder: 'crown', baseValue: 120, rarityBias: 'legendary' },
  { id: 'supercar', name: 'Суперкар', builder: 'supercar', baseValue: 150, rarityBias: 'legendary' },
  { id: 'crypto_farm', name: 'Крипто-ферма', builder: 'crypto_farm', baseValue: 95, rarityBias: 'epic' },
  { id: 'vintage_watch', name: 'Винтажные часы', builder: 'vintage_watch', baseValue: 60, rarityBias: 'rare' },
  { id: 'neon_guitar', name: 'Неон-гитара', builder: 'neon_guitar', baseValue: 75, rarityBias: 'epic' },
  { id: 'crystal_shard', name: 'Кристалл', builder: 'crystal_shard', baseValue: 90, rarityBias: 'epic' },
  { id: 'ancient_vase', name: 'Древняя ваза', builder: 'ancient_vase', baseValue: 50, rarityBias: 'uncommon' },
  { id: 'drone', name: 'Дрон', builder: 'drone', baseValue: 85, rarityBias: 'rare' },
  { id: 'trophy', name: 'Кубок', builder: 'trophy', baseValue: 65, rarityBias: 'rare' },
  { id: 'potion', name: 'Зелье удачи', builder: 'potion', baseValue: 40, rarityBias: 'uncommon' },
  { id: 'skateboard', name: 'Скейтборд', builder: 'skateboard', baseValue: 35, rarityBias: 'common' },
  { id: 'boombox', name: 'Бумбокс', builder: 'boombox', baseValue: 42, rarityBias: 'uncommon' },
  { id: 'space_helmet', name: 'Шлем астронавта', builder: 'space_helmet', baseValue: 110, rarityBias: 'legendary' },
  { id: 'diamond', name: 'Алмаз', builder: 'diamond', baseValue: 140, rarityBias: 'mythic' },
  { id: 'pizza', name: 'Пицца', builder: 'pizza', baseValue: 20, rarityBias: 'common' },
  { id: 'axe', name: 'Топор викинга', builder: 'axe', baseValue: 48, rarityBias: 'uncommon' },
  { id: 'laptop', name: 'Ноутбук', builder: 'laptop', baseValue: 70, rarityBias: 'rare' },
  { id: 'teddy', name: 'Плюшевый мишка', builder: 'teddy', baseValue: 25, rarityBias: 'common' },
  { id: 'radio', name: 'Радио', builder: 'radio', baseValue: 30, rarityBias: 'common' },
  { id: 'boot', name: 'Ковбойский сапог', builder: 'boot', baseValue: 22, rarityBias: 'common' },
  { id: 'energy_core', name: 'Энергоядро', builder: 'energy_core', baseValue: 130, rarityBias: 'mythic' },
  { id: 'shovel', name: 'Золотая лопата', builder: 'shovel', baseValue: 28, rarityBias: 'common' },
  { id: 'camera', name: 'Камера', builder: 'camera', baseValue: 58, rarityBias: 'uncommon' },
  { id: 'coffee', name: 'Кофейная кружка', builder: 'coffee', baseValue: 18, rarityBias: 'common' },
  { id: 'rocket', name: 'Модель ракеты', builder: 'rocket', baseValue: 100, rarityBias: 'legendary' },
  { id: 'gem_ring', name: 'Кольцо с камнем', builder: 'gem_ring', baseValue: 88, rarityBias: 'epic' },
  { id: 'arcade', name: 'Аркадный автомат', builder: 'arcade', baseValue: 115, rarityBias: 'legendary' },
  { id: 'safe_mini', name: 'Мини-сейф', builder: 'safe_mini', baseValue: 77, rarityBias: 'rare' },
  { id: 'lantern', name: 'Фонарь', builder: 'lantern', baseValue: 33, rarityBias: 'common', unlockLevel: 1 },
  { id: 'basketball', name: 'Мяч', builder: 'basketball', baseValue: 24, rarityBias: 'common', unlockLevel: 1 },
  { id: 'paint_can', name: 'Банка краски', builder: 'paint_can', baseValue: 19, rarityBias: 'common', unlockLevel: 1 },
  // Expanded set
  { id: 'hourglass', name: 'Песочные часы', builder: 'hourglass', baseValue: 52, rarityBias: 'uncommon', unlockLevel: 2 },
  { id: 'polaroid', name: 'Полароид', builder: 'polaroid', baseValue: 38, rarityBias: 'common', unlockLevel: 1 },
  { id: 'gramophone', name: 'Граммофон', builder: 'gramophone', baseValue: 95, rarityBias: 'rare', unlockLevel: 3 },
  { id: 'telescope', name: 'Телескоп', builder: 'telescope', baseValue: 72, rarityBias: 'rare', unlockLevel: 3 },
  { id: 'samurai_helm', name: 'Кабуто', builder: 'samurai_helm', baseValue: 110, rarityBias: 'epic', unlockLevel: 4 },
  { id: 'snowboard', name: 'Сноуборд', builder: 'snowboard', baseValue: 48, rarityBias: 'uncommon', unlockLevel: 2 },
  { id: 'microscope', name: 'Микроскоп', builder: 'microscope', baseValue: 68, rarityBias: 'rare', unlockLevel: 3 },
  { id: 'cash_stack', name: 'Пачка купюр', builder: 'cash_stack', baseValue: 90, rarityBias: 'rare', unlockLevel: 2 },
  { id: 'walkie', name: 'Рация', builder: 'walkie', baseValue: 36, rarityBias: 'common', unlockLevel: 1 },
  { id: 'fishing_rod', name: 'Удочка', builder: 'fishing_rod', baseValue: 42, rarityBias: 'uncommon', unlockLevel: 2 },
  { id: 'incense', name: 'Благовоние', builder: 'incense', baseValue: 28, rarityBias: 'common', unlockLevel: 1 },
  { id: 'jetpack', name: 'Джетпак', builder: 'jetpack', baseValue: 160, rarityBias: 'legendary', unlockLevel: 6 },
  { id: 'hologram_pad', name: 'Голо-пад', builder: 'hologram_pad', baseValue: 125, rarityBias: 'epic', unlockLevel: 5 },
  { id: 'briefcase', name: 'Дипломат', builder: 'briefcase', baseValue: 78, rarityBias: 'rare', unlockLevel: 3 },
  { id: 'boxing_glove', name: 'Боксёрская перчатка', builder: 'boxing_glove', baseValue: 44, rarityBias: 'uncommon', unlockLevel: 2 },
  { id: 'vinyl', name: 'Винил', builder: 'vinyl', baseValue: 55, rarityBias: 'uncommon', unlockLevel: 2 },
  { id: 'neon_sign', name: 'Неон-вывеска', builder: 'neon_sign', baseValue: 88, rarityBias: 'epic', unlockLevel: 4 },
  { id: 'hoverboard', name: 'Ховерборд', builder: 'hoverboard', baseValue: 140, rarityBias: 'legendary', unlockLevel: 7 },
  { id: 'treasure_map', name: 'Карта сокровищ', builder: 'treasure_map', baseValue: 66, rarityBias: 'rare', unlockLevel: 3 },
  { id: 'egyptian_cat', name: 'Бастет', builder: 'egyptian_cat', baseValue: 118, rarityBias: 'epic', unlockLevel: 5 },
  { id: 'plasma_sword', name: 'Плазменный клинок', builder: 'plasma_sword', baseValue: 175, rarityBias: 'legendary', unlockLevel: 8 },
  { id: 'antique_key', name: 'Старинный ключ', builder: 'antique_key', baseValue: 60, rarityBias: 'uncommon', unlockLevel: 2 },
  { id: 'soda_can', name: 'Банка соды', builder: 'soda_can', baseValue: 16, rarityBias: 'common', unlockLevel: 1 },
  { id: 'mecha_fist', name: 'Меха-кулак', builder: 'mecha_fist', baseValue: 135, rarityBias: 'epic', unlockLevel: 6 },
  { id: 'origami_crane', name: 'Оригами-журавль', builder: 'origami_crane', baseValue: 34, rarityBias: 'common', unlockLevel: 1 },
  { id: 'crystal_skull', name: 'Кристальный череп', builder: 'crystal_skull', baseValue: 190, rarityBias: 'mythic', unlockLevel: 9 },
  { id: 'rc_car', name: 'Радиомашинка', builder: 'rc_car', baseValue: 58, rarityBias: 'uncommon', unlockLevel: 2 },
  { id: 'potion_blue', name: 'Синее зелье', builder: 'potion_blue', baseValue: 46, rarityBias: 'uncommon', unlockLevel: 2 },
  { id: 'tarot_deck', name: 'Колода Таро', builder: 'tarot_deck', baseValue: 82, rarityBias: 'rare', unlockLevel: 4 },
  { id: 'satellite', name: 'Спутник', builder: 'satellite', baseValue: 155, rarityBias: 'legendary', unlockLevel: 7 },
  { id: 'sushi', name: 'Суши', builder: 'sushi', baseValue: 26, rarityBias: 'common', unlockLevel: 1 },
  { id: 'phoenix_feather', name: 'Перо феникса', builder: 'phoenix_feather', baseValue: 200, rarityBias: 'mythic', unlockLevel: 10 },
  { id: 'timepiece', name: 'Хронометр', builder: 'timepiece', baseValue: 105, rarityBias: 'epic', unlockLevel: 5 },
  { id: 'dragon_egg', name: 'Яйцо дракона', builder: 'dragon_egg', baseValue: 220, rarityBias: 'mythic', unlockLevel: 11 },
  { id: 'ammo_crate', name: 'Ящик боеприпасов', builder: 'ammo_crate', baseValue: 70, rarityBias: 'rare', unlockLevel: 3 },
  { id: 'magic_tome', name: 'Магический том', builder: 'magic_tome', baseValue: 145, rarityBias: 'legendary', unlockLevel: 6 },
  { id: 'steampunk_watch', name: 'Стимпанк-часы', builder: 'steampunk_watch', baseValue: 92, rarityBias: 'epic', unlockLevel: 4 },
  { id: 'ice_shard', name: 'Ледяной осколок', builder: 'ice_shard', baseValue: 98, rarityBias: 'epic', unlockLevel: 5 },
  { id: 'banana', name: 'Банан', builder: 'banana', baseValue: 14, rarityBias: 'common', unlockLevel: 1 },
  { id: 'ufo', name: 'НЛО', builder: 'ufo', baseValue: 180, rarityBias: 'legendary', unlockLevel: 8 },
  { id: 'knight_shield', name: 'Рыцарский щит', builder: 'knight_shield', baseValue: 86, rarityBias: 'rare', unlockLevel: 3 },
  { id: 'popcorn', name: 'Попкорн', builder: 'popcorn', baseValue: 18, rarityBias: 'common', unlockLevel: 1 },
  { id: 'cyber_mask', name: 'Кибер-маска', builder: 'cyber_mask', baseValue: 128, rarityBias: 'epic', unlockLevel: 6 },
  { id: 'fossil', name: 'Окаменелость', builder: 'fossil', baseValue: 64, rarityBias: 'uncommon', unlockLevel: 2 },
  { id: 'laser_cat', name: 'Лазер-кот', builder: 'laser_cat', baseValue: 170, rarityBias: 'legendary', unlockLevel: 7 },
  { id: 'gold_nugget', name: 'Золотой самородок', builder: 'gold_nugget', baseValue: 112, rarityBias: 'epic', unlockLevel: 4 },
  { id: 'crystal_heart', name: 'Кристальное сердце', builder: 'crystal_heart', baseValue: 210, rarityBias: 'mythic', unlockLevel: 10 },
  { id: 'pirate_hat', name: 'Пиратская шляпа', builder: 'pirate_hat', baseValue: 50, rarityBias: 'uncommon', unlockLevel: 2 },
  { id: 'soda_gun', name: 'Сода-бластер', builder: 'soda_gun', baseValue: 74, rarityBias: 'rare', unlockLevel: 3 },
  { id: 'moon_rock', name: 'Лунный камень', builder: 'moon_rock', baseValue: 132, rarityBias: 'epic', unlockLevel: 5 },
  { id: 'disco_ball', name: 'Диско-шар', builder: 'disco_ball', baseValue: 85, rarityBias: 'rare', unlockLevel: 4 },
];

// Backfill unlockLevel for original defs
ITEM_DEFS.forEach((d) => {
  if (d.unlockLevel == null) d.unlockLevel = 1;
});

export const CONTAINER_TIERS = [
  {
    id: 'rusty',
    name: 'Ржавый контейнер',
    price: 80,
    blurb: 'Дешёвый старт · чаще Common',
    minRarityIndex: 0,
    luckBonus: 0,
    color: '#8a6a4a',
    accent: '#5c4030',
    unlockLevel: 1,
  },
  {
    id: 'military',
    name: 'Военный контейнер',
    price: 280,
    blurb: 'Uncommon+ чаще',
    minRarityIndex: 0,
    luckBonus: 8,
    color: '#3d5c3a',
    accent: '#2a3d28',
    unlockLevel: 2,
  },
  {
    id: 'sealed',
    name: 'Запечатанный ящик',
    price: 520,
    blurb: 'Смешанный пул · удача +12',
    minRarityIndex: 0,
    luckBonus: 12,
    color: '#5c4030',
    accent: '#f0a54a',
    unlockLevel: 3,
  },
  {
    id: 'golden',
    name: 'Золотой контейнер',
    price: 900,
    blurb: 'Rare / Epic шанс ↑',
    minRarityIndex: 1,
    luckBonus: 18,
    color: '#c9a227',
    accent: '#8b6914',
    unlockLevel: 4,
  },
  {
    id: 'arctic',
    name: 'Арктический сейф',
    price: 1600,
    blurb: 'Холодный лут · Rare+',
    minRarityIndex: 1,
    luckBonus: 22,
    color: '#4a6a7a',
    accent: '#7dd3fc',
    unlockLevel: 6,
  },
  {
    id: 'cyber',
    name: 'Кибер-сейф',
    price: 3200,
    blurb: 'Epic+ · Mythic возможен',
    minRarityIndex: 2,
    luckBonus: 32,
    color: '#1a3048',
    accent: '#3dd6c3',
    unlockLevel: 8,
  },
  {
    id: 'mythic_vault',
    name: 'Мифик-хранилище',
    price: 7500,
    blurb: 'Только верхние тиры',
    minRarityIndex: 3,
    luckBonus: 40,
    color: '#4a1830',
    accent: '#fb7185',
    unlockLevel: 11,
  },
];

const RARITY_ORDER = Object.keys(RARITIES);

export function createItemMesh(itemId) {
  const def = ITEM_DEFS.find((d) => d.id === itemId);
  if (!def) {
    console.warn('[items] unknown item', itemId);
    return dressItem(group([box(0.5, 0.5, 0.5, '#888'), 0, 0.25, 0]));
  }
  const builder = BUILDERS[def.builder];
  const mesh = builder ? builder() : group([box(0.5, 0.5, 0.5, '#888'), 0, 0.25, 0]);
  mesh.name = `item_${itemId}`;
  mesh.userData.itemId = itemId;
  dressItem(mesh, {
    shadowR: 0.42 + Math.min(0.35, (def.baseValue || 20) / 400),
    bobAmp: def.rarityBias === 'mythic' || def.rarityBias === 'legendary' ? 0.055 : 0.03,
    spinY: ['ufo', 'satellite', 'disco_ball', 'hoverboard'].includes(itemId) ? 1.2 : 0,
  });
  return mesh;
}

export function getItemDef(itemId) {
  return ITEM_DEFS.find((d) => d.id === itemId) || null;
}

export function calcSellValue(itemId, rarityId) {
  const def = getItemDef(itemId);
  const rar = RARITIES[rarityId] || RARITIES.common;
  if (!def) return 10;
  return Math.round(def.baseValue * rar.valueMul);
}

export function calcIncomePerSec(itemId, rarityId) {
  const def = getItemDef(itemId);
  const rar = RARITIES[rarityId] || RARITIES.common;
  if (!def) return 0.1;
  return +(def.baseValue * 0.012 * rar.incomeMul).toFixed(2);
}

/**
 * Weighted rarity roll. luck (0+) shifts weights toward higher tiers.
 * container.luckBonus and minRarityIndex further bias the roll.
 */
export function rollRarity(luck = 0, container = CONTAINER_TIERS[0]) {
  const minIdx = container.minRarityIndex || 0;
  const effectiveLuck = luck + (container.luckBonus || 0);
  const weights = RARITY_ORDER.map((id, idx) => {
    if (idx < minIdx) return 0;
    const base = RARITIES[id].weight;
    const boost = 1 + effectiveLuck * 0.035 * idx;
    return base * boost;
  });
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let r = Math.random() * total;
  for (let i = 0; i < weights.length; i += 1) {
    r -= weights[i];
    if (r <= 0) return RARITY_ORDER[i];
  }
  return RARITY_ORDER[RARITY_ORDER.length - 1];
}

export function rollLoot(luck = 0, container = CONTAINER_TIERS[0], playerLevel = 99) {
  const rarity = rollRarity(luck, container);
  const pool = ITEM_DEFS.filter((d) => (d.unlockLevel || 1) <= playerLevel);
  const defs = pool.length ? pool : ITEM_DEFS;
  const scored = defs.map((def) => {
    const biasIdx = RARITY_ORDER.indexOf(def.rarityBias || 'common');
    const rolledIdx = RARITY_ORDER.indexOf(rarity);
    const affinity = 1 + Math.max(0, 3 - Math.abs(biasIdx - rolledIdx));
    return { def, w: affinity };
  });
  const total = scored.reduce((a, s) => a + s.w, 0);
  let r = Math.random() * total;
  let picked = scored[0].def;
  for (const s of scored) {
    r -= s.w;
    if (r <= 0) {
      picked = s.def;
      break;
    }
  }
  const value = calcSellValue(picked.id, rarity);
  const income = calcIncomePerSec(picked.id, rarity);
  return {
    uid: `${picked.id}_${Date.now()}_${Math.floor(Math.random() * 1e5)}`,
    itemId: picked.id,
    name: picked.name,
    rarity,
    value,
    income,
  };
}

export function disposeObject3D(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material.dispose();
    }
  });
}
