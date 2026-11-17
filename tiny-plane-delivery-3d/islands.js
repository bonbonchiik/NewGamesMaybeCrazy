import * as THREE from 'three';

const SKY = 0x4db8e8;
const FOG = 0x7ec8e8;

/**
 * Archipelago: ocean + 5 low-poly islands with runways, landmarks and boost rings.
 */
export class IslandsWorld {
  constructor(scene) {
    this.scene = scene;
    this.islands = [];
    this.rings = [];
    this._groundSamples = [];
    this._disposables = [];
    this._clock = 0;

    this._buildSkyAtmosphere();
    this._buildOcean();
    this._buildIslands();
    this._buildBoostRings();
  }

  _track(obj) {
    this._disposables.push(obj);
    return obj;
  }

  _mat(params) {
    const m = new THREE.MeshStandardMaterial(params);
    this._track(m);
    return m;
  }

  _geo(g) {
    this._track(g);
    return g;
  }

  _buildSkyAtmosphere() {
    this.scene.background = new THREE.Color(SKY);
    this.scene.fog = new THREE.Fog(FOG, 80, 380);

    const hemi = new THREE.HemisphereLight(0xb8e8ff, 0x3a6a3a, 0.85);
    this.scene.add(hemi);
    this.hemi = hemi;

    const sun = new THREE.DirectionalLight(0xfff2d6, 1.15);
    sun.position.set(60, 90, 40);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 280;
    sun.shadow.camera.left = -120;
    sun.shadow.camera.right = 120;
    sun.shadow.camera.top = 120;
    sun.shadow.camera.bottom = -120;
    sun.shadow.bias = -0.00025;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);
    this.sun = sun;

    const fill = new THREE.DirectionalLight(0x88bbff, 0.25);
    fill.position.set(-40, 30, -50);
    this.scene.add(fill);
  }

  _buildOcean() {
    const geo = this._geo(new THREE.PlaneGeometry(900, 900, 64, 64));
    // Gentle vertex ripple baked in
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      pos.setZ(i, Math.sin(x * 0.04) * 0.35 + Math.cos(y * 0.035) * 0.3);
    }
    geo.computeVertexNormals();

    const mat = this._mat({
      color: 0x1f8ec0,
      roughness: 0.35,
      metalness: 0.15,
      flatShading: true,
    });
    const ocean = new THREE.Mesh(geo, mat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = 0;
    ocean.receiveShadow = true;
    this.scene.add(ocean);
    this.ocean = ocean;

    // Far water tint disc
    const disc = new THREE.Mesh(
      this._geo(new THREE.CircleGeometry(420, 48)),
      this._mat({ color: 0x1678a8, roughness: 0.6, metalness: 0.05 }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = -0.4;
    this.scene.add(disc);
  }

  _buildIslands() {
    const specs = [
      { id: 'harbor', name: 'Гавань', pos: [0, 0], radius: 28, height: 3.2, color: 0x6fbf5a, sand: 0xe8d39a, features: ['tower', 'hangar', 'palms', 'boats', 'village'] },
      { id: 'volcano', name: 'Вулкан', pos: [95, -40], radius: 32, height: 4, color: 0x5aa85a, sand: 0xd9c08a, features: ['volcano', 'lighthouse', 'rocks'] },
      { id: 'bridge', name: 'Мосты', pos: [-80, 55], radius: 26, height: 3, color: 0x71c46a, sand: 0xefd6a0, features: ['bridge', 'palms', 'boats'] },
      { id: 'mesa', name: 'Плато', pos: [70, 90], radius: 30, height: 5, color: 0x8bc34a, sand: 0xe0b878, features: ['mesa', 'lighthouse', 'windmill'] },
      { id: 'atoll', name: 'Атолл', pos: [-100, -70], radius: 24, height: 2.6, color: 0x4caf70, sand: 0xffe0a8, features: ['palms', 'tower', 'boats'] },
      { id: 'lagoon', name: 'Лагуна', pos: [40, -110], radius: 22, height: 2.4, color: 0x2ecc71, sand: 0xf5d76e, features: ['palms', 'village', 'boats'] },
      { id: 'spire', name: 'Шпиль', pos: [-50, 120], radius: 27, height: 4.2, color: 0x58d68d, sand: 0xedbb99, features: ['mesa', 'tower', 'rocks'] },
      { id: 'market', name: 'Базар', pos: [130, 40], radius: 25, height: 3.1, color: 0x52be80, sand: 0xf0b27a, features: ['hangar', 'village', 'windmill'] },
      { id: 'reef', name: 'Риф', pos: [-140, 10], radius: 23, height: 2.8, color: 0x1abc9c, sand: 0xfad7a0, features: ['palms', 'lighthouse', 'boats'] },
      { id: 'canyon', name: 'Каньон', pos: [20, 150], radius: 29, height: 5.5, color: 0xa3e4d7, sand: 0xd5a66a, features: ['mesa', 'rocks', 'tower'] },
      { id: 'temple', name: 'Храм', pos: [-120, -130], radius: 26, height: 3.6, color: 0x7dcea0, sand: 0xf5cba7, features: ['temple', 'palms', 'lighthouse'] },
      { id: 'outpost', name: 'Форпост', pos: [160, -90], radius: 24, height: 3.3, color: 0x82e0aa, sand: 0xe8daef, features: ['hangar', 'tower', 'windmill', 'rocks'] },
    ];

    for (const s of specs) {
      const island = this._makeIsland(s);
      this.islands.push(island);
      this.scene.add(island.group);
    }
  }

  _makeIsland(spec) {
    const group = new THREE.Group();
    group.position.set(spec.pos[0], 0, spec.pos[1]);
    group.name = spec.id;

    const sandMat = this._mat({ color: spec.sand, roughness: 0.9, flatShading: true });
    const grassMat = this._mat({ color: spec.color, roughness: 0.85, flatShading: true });
    const rockMat = this._mat({ color: 0x8a8f7a, roughness: 0.95, flatShading: true });

    // Base disc (sand)
    const base = new THREE.Mesh(
      this._geo(new THREE.CylinderGeometry(spec.radius, spec.radius * 1.08, spec.height, 20)),
      sandMat,
    );
    base.position.y = spec.height * 0.5;
    base.receiveShadow = true;
    base.castShadow = true;
    group.add(base);

    // Grass top
    const top = new THREE.Mesh(
      this._geo(new THREE.CylinderGeometry(spec.radius * 0.82, spec.radius * 0.88, 0.6, 18)),
      grassMat,
    );
    top.position.y = spec.height + 0.2;
    top.receiveShadow = true;
    group.add(top);

    // Runway
    const runwayLen = spec.radius * 1.35;
    const runway = new THREE.Mesh(
      this._geo(new THREE.BoxGeometry(4.2, 0.12, runwayLen)),
      this._mat({ color: 0x3a3f48, roughness: 0.75, metalness: 0.1 }),
    );
    runway.position.y = spec.height + 0.55;
    runway.receiveShadow = true;
    group.add(runway);

    // Runway stripes
    for (let i = -4; i <= 4; i++) {
      const stripe = new THREE.Mesh(
        this._geo(new THREE.BoxGeometry(0.35, 0.05, 1.2)),
        this._mat({ color: 0xf5f0d8, roughness: 0.6 }),
      );
      stripe.position.set(0, spec.height + 0.62, i * 3.2);
      group.add(stripe);
    }

    // Threshold lights
    for (const z of [-runwayLen * 0.45, runwayLen * 0.45]) {
      for (const x of [-2.3, 2.3]) {
        const light = new THREE.Mesh(
          this._geo(new THREE.BoxGeometry(0.35, 0.25, 0.35)),
          this._mat({ color: 0xffee66, emissive: 0xffaa22, emissiveIntensity: 0.8 }),
        );
        light.position.set(x, spec.height + 0.7, z);
        group.add(light);
      }
    }

    const features = spec.features || [];
    if (features.includes('volcano')) {
      const cone = new THREE.Mesh(this._geo(new THREE.ConeGeometry(7, 14, 8)), rockMat);
      cone.position.set(-8, spec.height + 7, -6);
      cone.castShadow = true;
      group.add(cone);
      const lava = new THREE.Mesh(
        this._geo(new THREE.CylinderGeometry(1.8, 2.2, 0.4, 8)),
        this._mat({ color: 0xff5a1f, emissive: 0xff3a00, emissiveIntensity: 0.7 }),
      );
      lava.position.set(-8, spec.height + 14.1, -6);
      group.add(lava);
    }

    if (features.includes('mesa')) {
      const mesa = new THREE.Mesh(
        this._geo(new THREE.CylinderGeometry(6, 7.5, 8, 6)),
        rockMat,
      );
      mesa.position.set(8, spec.height + 4, 6);
      mesa.castShadow = true;
      group.add(mesa);
    }

    if (features.includes('lighthouse') || features.includes('tower')) {
      const tower = new THREE.Mesh(
        this._geo(new THREE.CylinderGeometry(0.7, 0.9, 8, 8)),
        this._mat({ color: 0xf2f2f2, roughness: 0.6 }),
      );
      tower.position.set(spec.radius * 0.55, spec.height + 4.5, -spec.radius * 0.2);
      tower.castShadow = true;
      group.add(tower);
      const lamp = new THREE.Mesh(
        this._geo(new THREE.SphereGeometry(0.55, 10, 10)),
        this._mat({ color: 0xfff0a0, emissive: 0xffcc44, emissiveIntensity: 1.2 }),
      );
      lamp.position.copy(tower.position);
      lamp.position.y += 4.4;
      group.add(lamp);
      const point = new THREE.PointLight(0xffd080, 1.2, 40);
      point.position.copy(lamp.position);
      group.add(point);
    }

    if (features.includes('hangar')) {
      const hangar = new THREE.Mesh(
        this._geo(new THREE.BoxGeometry(8, 3.2, 6)),
        this._mat({ color: 0xc4d0dc, roughness: 0.5, metalness: 0.25 }),
      );
      hangar.position.set(-10, spec.height + 2.1, 8);
      hangar.castShadow = true;
      group.add(hangar);
      const door = new THREE.Mesh(
        this._geo(new THREE.BoxGeometry(5, 2.4, 0.2)),
        this._mat({ color: 0x2a4058, roughness: 0.5 }),
      );
      door.position.set(-10, spec.height + 1.7, 5.1);
      group.add(door);
    }

    if (features.includes('bridge')) {
      const pier = new THREE.Mesh(
        this._geo(new THREE.BoxGeometry(3, 0.35, 18)),
        this._mat({ color: 0x8d6b4a, roughness: 0.85 }),
      );
      pier.position.set(0, spec.height * 0.55, spec.radius + 6);
      group.add(pier);
      for (const z of [spec.radius + 2, spec.radius + 10]) {
        for (const x of [-1.2, 1.2]) {
          const post = new THREE.Mesh(
            this._geo(new THREE.CylinderGeometry(0.15, 0.18, 2.2, 6)),
            this._mat({ color: 0x6b4f35 }),
          );
          post.position.set(x, 1.1, z);
          group.add(post);
        }
      }
    }

    if (features.includes('palms')) {
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const r = spec.radius * 0.55;
        this._addPalm(group, Math.cos(ang) * r, spec.height + 0.6, Math.sin(ang) * r);
      }
    }

    if (features.includes('boats')) {
      for (let i = 0; i < 2; i++) {
        const boat = new THREE.Group();
        const hull = new THREE.Mesh(
          this._geo(new THREE.BoxGeometry(1.8, 0.4, 0.7)),
          this._mat({ color: 0xc0392b, flatShading: true }),
        );
        boat.add(hull);
        const mast = new THREE.Mesh(
          this._geo(new THREE.CylinderGeometry(0.04, 0.05, 1.4, 5)),
          this._mat({ color: 0xeeeeee }),
        );
        mast.position.y = 0.9;
        boat.add(mast);
        boat.position.set(
          (i === 0 ? 1 : -1) * (spec.radius * 0.9 + 4),
          0.35,
          spec.radius * 0.2,
        );
        boat.userData.bob = Math.random() * Math.PI * 2;
        boat.userData.isBoat = true;
        group.add(boat);
        this._boats = this._boats || [];
        this._boats.push(boat);
      }
    }

    if (features.includes('village')) {
      for (let i = 0; i < 3; i++) {
        const hut = new THREE.Mesh(
          this._geo(new THREE.BoxGeometry(1.4, 1.1, 1.4)),
          this._mat({ color: 0xd7ccc8, flatShading: true }),
        );
        hut.position.set(-6 + i * 3.2, spec.height + 1.1, 8);
        hut.castShadow = true;
        group.add(hut);
        const roof = new THREE.Mesh(
          this._geo(new THREE.ConeGeometry(1.2, 0.8, 4)),
          this._mat({ color: 0xe67e22, flatShading: true }),
        );
        roof.position.copy(hut.position);
        roof.position.y += 0.9;
        group.add(roof);
      }
    }

    if (features.includes('rocks')) {
      for (let i = 0; i < 4; i++) {
        const rock = new THREE.Mesh(
          this._geo(new THREE.DodecahedronGeometry(0.7 + Math.random() * 0.6, 0)),
          rockMat,
        );
        const a = Math.random() * Math.PI * 2;
        rock.position.set(Math.cos(a) * spec.radius * 0.7, spec.height + 0.8, Math.sin(a) * spec.radius * 0.7);
        rock.castShadow = true;
        group.add(rock);
      }
    }

    if (features.includes('windmill')) {
      const pole = new THREE.Mesh(
        this._geo(new THREE.CylinderGeometry(0.25, 0.35, 6, 6)),
        this._mat({ color: 0xecf0f1 }),
      );
      pole.position.set(6, spec.height + 3.5, -4);
      group.add(pole);
      const rotor = new THREE.Group();
      rotor.position.copy(pole.position);
      rotor.position.y += 2.6;
      rotor.userData.isWindmill = true;
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(
          this._geo(new THREE.BoxGeometry(0.2, 2.2, 0.08)),
          this._mat({ color: 0xf5b041 }),
        );
        blade.position.y = 1.0;
        const pivot = new THREE.Group();
        pivot.rotation.z = (i * Math.PI) / 2;
        pivot.add(blade);
        rotor.add(pivot);
      }
      group.add(rotor);
      this._windmills = this._windmills || [];
      this._windmills.push(rotor);
    }

    if (features.includes('temple')) {
      const base = new THREE.Mesh(
        this._geo(new THREE.BoxGeometry(6, 1.2, 6)),
        this._mat({ color: 0xd5d8dc, flatShading: true }),
      );
      base.position.set(5, spec.height + 1.2, 4);
      group.add(base);
      const mid = new THREE.Mesh(
        this._geo(new THREE.BoxGeometry(4, 1.2, 4)),
        this._mat({ color: 0xaeb6bf, flatShading: true }),
      );
      mid.position.set(5, spec.height + 2.4, 4);
      group.add(mid);
      const top = new THREE.Mesh(
        this._geo(new THREE.ConeGeometry(2.2, 2.5, 4)),
        this._mat({ color: 0xf4d03f, flatShading: true }),
      );
      top.position.set(5, spec.height + 4.2, 4);
      group.add(top);
    }

    // Soft island shadow disc
    const ishadow = new THREE.Mesh(
      this._geo(new THREE.CircleGeometry(spec.radius * 1.15, 24)),
      this._mat({ color: 0x0a2030, transparent: true, opacity: 0.22, depthWrite: false }),
    );
    ishadow.rotation.x = -Math.PI / 2;
    ishadow.position.y = 0.05;
    group.add(ishadow);

    // Pickup pad marker (scale-animated later)
    const pad = new THREE.Mesh(
      this._geo(new THREE.RingGeometry(2.2, 3.0, 24)),
      this._mat({ color: 0xffd24a, emissive: 0xffaa00, emissiveIntensity: 0.4, side: THREE.DoubleSide }),
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(0, spec.height + 0.7, -runwayLen * 0.28);
    pad.name = 'pad';
    group.add(pad);

    const runwayYaw = 0;
    const island = {
      id: spec.id,
      name: spec.name,
      group,
      radius: spec.radius,
      height: spec.height + 0.55,
      runwayLen,
      runwayYaw,
      pad,
      position: group.position,
    };

    // Ground height samples for collision
    this._groundSamples.push({
      x: spec.pos[0],
      z: spec.pos[1],
      r: spec.radius * 0.95,
      y: spec.height + 0.55,
    });

    return island;
  }

  _addPalm(parent, x, y, z) {
    const trunk = new THREE.Mesh(
      this._geo(new THREE.CylinderGeometry(0.12, 0.2, 2.6, 5)),
      this._mat({ color: 0x8b5a2b, flatShading: true }),
    );
    trunk.position.set(x, y + 1.3, z);
    trunk.castShadow = true;
    parent.add(trunk);
    const leafMat = this._mat({ color: 0x3d9e4a, flatShading: true });
    for (let i = 0; i < 5; i++) {
      const leaf = new THREE.Mesh(this._geo(new THREE.ConeGeometry(0.35, 1.4, 4)), leafMat);
      leaf.position.set(x, y + 2.6, z);
      leaf.rotation.z = 0.9;
      leaf.rotation.y = (i / 5) * Math.PI * 2;
      parent.add(leaf);
    }
  }

  _buildBoostRings() {
    const spots = [
      [40, 28, -10], [-35, 32, 30], [20, 40, 60], [-55, 36, -25],
      [60, 45, 20], [-20, 50, -55], [90, 38, 70], [-90, 42, -40],
      [110, 48, -20], [-60, 55, 90], [30, 60, -90], [-130, 40, -20],
      [150, 44, -50], [0, 70, 100], [-40, 52, -120],
    ];
    for (const [x, y, z] of spots) {
      const ring = this._makeRing();
      ring.group.position.set(x, y, z);
      ring.group.lookAt(x + 8, y, z + 4);
      this.scene.add(ring.group);
      this.rings.push(ring);
    }
  }

  _makeRing() {
    const group = new THREE.Group();
    const torus = new THREE.Mesh(
      this._geo(new THREE.TorusGeometry(4.5, 0.35, 10, 28)),
      this._mat({
        color: 0x66f0ff,
        emissive: 0x22d0ff,
        emissiveIntensity: 0.9,
        roughness: 0.3,
        metalness: 0.4,
      }),
    );
    torus.castShadow = true;
    group.add(torus);

    const glow = new THREE.PointLight(0x55e0ff, 1.4, 28);
    group.add(glow);

    // Inner spark disc (invisible collider reference)
    group.scale.setScalar(0.01);
    return {
      group,
      torus,
      collected: false,
      pop: 0,
      cooldown: 0,
    };
  }

  /** Approximate ground height under xz for island tops / water. */
  getGroundHeight(x, z) {
    let best = 0.4;
    for (const s of this._groundSamples) {
      const dx = x - s.x;
      const dz = z - s.z;
      const d = Math.hypot(dx, dz);
      if (d < s.r) {
        const edge = 1 - d / s.r;
        const h = s.y * (0.85 + 0.15 * edge);
        if (h > best) best = h;
      }
    }
    return best;
  }

  getIslandById(id) {
    return this.islands.find((i) => i.id === id);
  }

  randomIsland(excludeId = null) {
    const pool = this.islands.filter((i) => i.id !== excludeId);
    return pool[(Math.random() * pool.length) | 0];
  }

  /** World position of runway touchdown / pickup. */
  getRunwayPoint(island, t = 0) {
    // t: -1 start, 0 center, 1 end along runway local Z
    const local = new THREE.Vector3(0, island.height + 1.2, t * island.runwayLen * 0.35);
    return island.group.localToWorld(local);
  }

  getPadWorld(island) {
    const p = new THREE.Vector3();
    island.pad.getWorldPosition(p);
    return p;
  }

  update(dt, planePos) {
    this._clock += dt;
    if (this.ocean) {
      this.ocean.rotation.z = Math.sin(this._clock * 0.15) * 0.002;
    }

    for (const boat of this._boats || []) {
      boat.userData.bob = (boat.userData.bob || 0) + dt;
      boat.position.y = 0.35 + Math.sin(boat.userData.bob * 1.6) * 0.12;
      boat.rotation.z = Math.sin(boat.userData.bob * 1.1) * 0.06;
    }
    for (const w of this._windmills || []) {
      w.rotation.z += dt * 1.4;
    }

    // Animate pads & ring pop-in
    for (const island of this.islands) {
      const s = 1 + Math.sin(this._clock * 3 + island.radius) * 0.05;
      island.pad.scale.set(s, s, s);
    }

    for (const ring of this.rings) {
      if (ring.pop < 1) {
        ring.pop = Math.min(1, ring.pop + dt * 1.5);
        const e = 1 + 0.7 * (1 - ring.pop) * Math.sin(ring.pop * Math.PI);
        const s = THREE.MathUtils.smootherstep(ring.pop, 0, 1) * e;
        ring.group.scale.setScalar(Math.max(0.01, s));
      }
      ring.torus.rotation.z += dt * 1.2;
      ring.cooldown = Math.max(0, ring.cooldown - dt);

      if (planePos && ring.cooldown <= 0) {
        const d = ring.group.position.distanceTo(planePos);
        if (d < 5.5) {
          ring.cooldown = 4;
          ring.collected = true;
          // Pulse
          ring.pop = 0.4;
          return ring;
        }
      }
    }
    return null;
  }

  dispose() {
    for (const island of this.islands) {
      this.scene.remove(island.group);
    }
    for (const ring of this.rings) {
      this.scene.remove(ring.group);
    }
    if (this.ocean) this.scene.remove(this.ocean);
    if (this.hemi) this.scene.remove(this.hemi);
    if (this.sun) this.scene.remove(this.sun);

    for (const d of this._disposables) {
      if (d.dispose) d.dispose();
    }
    this._disposables.length = 0;
    this.islands.length = 0;
    this.rings.length = 0;
    this._groundSamples.length = 0;
  }
}
