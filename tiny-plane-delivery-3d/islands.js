import * as THREE from 'three';

const SKY_TOP = '#5eb0e8';
const SKY_HORIZON = '#d4eef8';
const SKY_BOTTOM = '#4aa8d4';
const FOG = 0xc5e6f4;

/**
 * Archipelago: ocean + islands with runways, landmarks and boost rings.
 */
export class IslandsWorld {
  constructor(scene) {
    this.scene = scene;
    this.islands = [];
    this.rings = [];
    this._groundSamples = [];
    this._disposables = [];
    this._clock = 0;
    this._oceanBase = null;
    this.clouds = [];

    this._buildSkyAtmosphere();
    this._buildOcean();
    this._buildClouds();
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

  _makeSkyTexture() {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, SKY_TOP);
    g.addColorStop(0.45, SKY_HORIZON);
    g.addColorStop(0.62, '#9fd4ea');
    g.addColorStop(1, SKY_BOTTOM);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    this._track(tex);
    return tex;
  }

  _makeOceanTexture() {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    // Seamless soft noise — no directional gradient (that tiles as a grid)
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / size) * Math.PI * 2;
        const v = (y / size) * Math.PI * 2;
        const n =
          Math.sin(u * 2 + v) * 0.35 +
          Math.sin(u * 3 - v * 2) * 0.25 +
          Math.sin(u + v * 3) * 0.2 +
          Math.sin(u * 5 + v * 4) * 0.12;
        const tone = 150 + n * 28; // soft cyan band
        const i = (y * size + x) * 4;
        d[i] = tone * 0.55;
        d[i + 1] = tone * 0.88;
        d[i + 2] = tone + 18;
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 14);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    this._track(tex);
    return tex;
  }

  _buildSkyAtmosphere() {
    this.scene.background = this._makeSkyTexture();
    this.scene.fog = new THREE.FogExp2(FOG, 0.0034);

    const hemi = new THREE.HemisphereLight(0xe8f6ff, 0x3d7a55, 1.05);
    this.scene.add(hemi);
    this.hemi = hemi;

    const sun = new THREE.DirectionalLight(0xfff4dc, 1.15);
    sun.position.set(80, 120, 40);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1536, 1536);
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 260;
    sun.shadow.camera.left = -100;
    sun.shadow.camera.right = 100;
    sun.shadow.camera.top = 100;
    sun.shadow.camera.bottom = -100;
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.05;
    sun.shadow.radius = 3.5;
    this.scene.add(sun);
    this.sun = sun;

    const fill = new THREE.DirectionalLight(0xb0d0ff, 0.42);
    fill.position.set(-60, 50, -70);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffe8c0, 0.22);
    rim.position.set(20, 30, -90);
    this.scene.add(rim);

    // Soft sun disc for depth cue
    const sunMesh = new THREE.Mesh(
      this._geo(new THREE.SphereGeometry(10, 16, 16)),
      new THREE.MeshBasicMaterial({ color: 0xfff3cc, fog: false, transparent: true, opacity: 0.92 }),
    );
    sunMesh.position.copy(sun.position).normalize().multiplyScalar(290);
    this.scene.add(sunMesh);
  }

  _buildOcean() {
    const geo = this._geo(new THREE.PlaneGeometry(1000, 1000, 112, 112));
    const pos = geo.attributes.position;
    this._oceanBase = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const h =
        Math.sin(x * 0.024) * 0.55 +
        Math.cos(y * 0.02) * 0.42 +
        Math.sin((x + y) * 0.014) * 0.28 +
        Math.sin(x * 0.07 + y * 0.05) * 0.12;
      pos.setZ(i, h);
      this._oceanBase[i] = h;
    }
    geo.computeVertexNormals();

    const mat = this._mat({
      map: this._makeOceanTexture(),
      color: 0x7ad4ee,
      roughness: 0.28,
      metalness: 0.14,
      flatShading: false,
    });
    const ocean = new THREE.Mesh(geo, mat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = 0;
    // Soft painted discs under islands look cleaner than hard shadow blobs on water
    ocean.receiveShadow = false;
    this.scene.add(ocean);
    this.ocean = ocean;

    const disc = new THREE.Mesh(
      this._geo(new THREE.CircleGeometry(520, 72)),
      this._mat({ color: 0x1a6a94, roughness: 0.7, metalness: 0.04 }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = -1.1;
    this.scene.add(disc);

    // Soft horizon veil — low opacity so it doesn't read as a white band
    const haze = new THREE.Mesh(
      this._geo(new THREE.RingGeometry(280, 500, 64)),
      new THREE.MeshBasicMaterial({
        color: FOG,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    haze.rotation.x = -Math.PI / 2;
    haze.position.y = 1.2;
    this.scene.add(haze);
  }

  _buildClouds() {
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xf7fbff,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this._track(cloudMat);
    const cloudShade = new THREE.MeshBasicMaterial({
      color: 0xd8e8f4,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    });
    this._track(cloudShade);

    for (let i = 0; i < 22; i++) {
      const g = new THREE.Group();
      const blobs = 4 + ((Math.random() * 4) | 0);
      for (let b = 0; b < blobs; b++) {
        const s = 5 + Math.random() * 8;
        const mat = b % 3 === 0 ? cloudShade : cloudMat;
        const puff = new THREE.Mesh(this._geo(new THREE.SphereGeometry(s, 8, 7)), mat);
        puff.position.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 3.5, (Math.random() - 0.5) * 10);
        puff.scale.y = 0.38 + Math.random() * 0.22;
        puff.castShadow = false;
        puff.receiveShadow = false;
        g.add(puff);
      }
      const ang = (i / 22) * Math.PI * 2 + Math.random() * 0.2;
      const rad = 100 + Math.random() * 170;
      g.position.set(Math.cos(ang) * rad, 48 + Math.random() * 38, Math.sin(ang) * rad);
      g.userData.drift = 0.6 + Math.random() * 1.2;
      g.userData.baseY = g.position.y;
      this.scene.add(g);
      this.clouds.push(g);
    }
  }

  _buildIslands() {
    const specs = [
      { id: 'harbor', name: 'Гавань', pos: [0, 0], radius: 28, height: 3.2, color: 0x5cb86a, sand: 0xedc98a, features: ['tower', 'hangar', 'palms', 'boats', 'village'] },
      { id: 'volcano', name: 'Вулкан', pos: [95, -40], radius: 32, height: 4, color: 0x4fa35c, sand: 0xd9b078, features: ['volcano', 'lighthouse', 'rocks'] },
      { id: 'bridge', name: 'Мосты', pos: [-80, 55], radius: 26, height: 3, color: 0x62c06e, sand: 0xf0d49a, features: ['bridge', 'palms', 'boats'] },
      { id: 'mesa', name: 'Плато', pos: [70, 90], radius: 30, height: 5, color: 0x78bf4e, sand: 0xe0b070, features: ['mesa', 'lighthouse', 'windmill'] },
      { id: 'atoll', name: 'Атолл', pos: [-100, -70], radius: 24, height: 2.6, color: 0x45b878, sand: 0xffe2a0, features: ['palms', 'tower', 'boats'] },
      { id: 'lagoon', name: 'Лагуна', pos: [40, -110], radius: 22, height: 2.4, color: 0x3dce78, sand: 0xf5d76e, features: ['palms', 'village', 'boats'] },
      { id: 'spire', name: 'Шпиль', pos: [-50, 120], radius: 27, height: 4.2, color: 0x55c882, sand: 0xedbb99, features: ['mesa', 'tower', 'rocks'] },
      { id: 'market', name: 'Базар', pos: [130, 40], radius: 25, height: 3.1, color: 0x4cbe70, sand: 0xf0b27a, features: ['hangar', 'village', 'windmill'] },
      { id: 'reef', name: 'Риф', pos: [-140, 10], radius: 23, height: 2.8, color: 0x2db89a, sand: 0xfad7a0, features: ['palms', 'lighthouse', 'boats'] },
      { id: 'canyon', name: 'Каньон', pos: [20, 150], radius: 29, height: 5.5, color: 0x6ec4a0, sand: 0xd5a66a, features: ['mesa', 'rocks', 'tower'] },
      { id: 'temple', name: 'Храм', pos: [-120, -130], radius: 26, height: 3.6, color: 0x5cbe88, sand: 0xf5cba7, features: ['temple', 'palms', 'lighthouse'] },
      { id: 'outpost', name: 'Форпост', pos: [160, -90], radius: 24, height: 3.3, color: 0x68d090, sand: 0xe8d8c8, features: ['hangar', 'tower', 'windmill', 'rocks'] },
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

    const sandMat = this._mat({ color: spec.sand, roughness: 0.92, flatShading: true });
    const grassMat = this._mat({ color: spec.color, roughness: 0.88, flatShading: true });
    const rockMat = this._mat({ color: 0x8a8f7a, roughness: 0.95, flatShading: true });

    // Organic island base — irregular radial silhouette
    const baseGeo = this._geo(new THREE.CylinderGeometry(spec.radius, spec.radius * 1.12, spec.height, 28, 3));
    this._displaceIsland(baseGeo, spec.radius, 0.12);
    const base = new THREE.Mesh(baseGeo, sandMat);
    base.position.y = spec.height * 0.5;
    base.receiveShadow = true;
    base.castShadow = false; // painted water shadow discs look cleaner
    group.add(base);

    // Beach ring
    const beach = new THREE.Mesh(
      this._geo(new THREE.CylinderGeometry(spec.radius * 0.92, spec.radius * 1.02, 0.35, 28)),
      this._mat({ color: 0xf0d9a8, roughness: 0.95, flatShading: true }),
    );
    beach.position.y = spec.height + 0.05;
    beach.receiveShadow = true;
    group.add(beach);

    // Grass top with slight noise
    const topGeo = this._geo(new THREE.CylinderGeometry(spec.radius * 0.78, spec.radius * 0.86, 0.7, 24, 2));
    this._displaceIsland(topGeo, spec.radius * 0.8, 0.18);
    const top = new THREE.Mesh(topGeo, grassMat);
    top.position.y = spec.height + 0.45;
    top.receiveShadow = true;
    top.castShadow = true;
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

    // Runway centerline dashes — flush painted marks, not floating blocks
    for (let i = -4; i <= 4; i++) {
      const stripe = new THREE.Mesh(
        this._geo(new THREE.BoxGeometry(0.28, 0.02, 1.5)),
        this._mat({ color: 0xf8f4e0, roughness: 0.55, metalness: 0.05 }),
      );
      stripe.position.set(0, spec.height + 0.62, i * 3.4);
      group.add(stripe);
    }
    // Edge lines
    for (const x of [-1.85, 1.85]) {
      const edge = new THREE.Mesh(
        this._geo(new THREE.BoxGeometry(0.12, 0.015, runwayLen * 0.92)),
        this._mat({ color: 0xf0ead0, roughness: 0.55 }),
      );
      edge.position.set(x, spec.height + 0.615, 0);
      group.add(edge);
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
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 2 + 0.25;
        const r = spec.radius * (0.48 + (i % 2) * 0.12);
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
      const hutColors = [0xd7ccc8, 0xe8d5c0, 0xcfc8bc, 0xd4c4b0];
      const roofColors = [0xe67e22, 0xc0392b, 0xd4a017, 0xb9770e];
      for (let i = 0; i < 4; i++) {
        const hut = new THREE.Mesh(
          this._geo(new THREE.BoxGeometry(1.5, 1.15, 1.5)),
          this._mat({ color: hutColors[i % hutColors.length], flatShading: true }),
        );
        hut.position.set(-7 + i * 3.0, spec.height + 1.15, 7 + (i % 2) * 1.5);
        hut.rotation.y = (i - 1.5) * 0.12;
        hut.castShadow = true;
        group.add(hut);
        const roof = new THREE.Mesh(
          this._geo(new THREE.ConeGeometry(1.35, 0.95, 4)),
          this._mat({ color: roofColors[i % roofColors.length], flatShading: true }),
        );
        roof.position.copy(hut.position);
        roof.position.y += 0.95;
        roof.rotation.y = Math.PI / 4 + hut.rotation.y;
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

    // Soft island shadow + shallow foam ring (painted, not realtime)
    const ishadow = new THREE.Mesh(
      this._geo(new THREE.CircleGeometry(spec.radius * 1.22, 32)),
      new THREE.MeshBasicMaterial({ color: 0x0a2840, transparent: true, opacity: 0.28, depthWrite: false }),
    );
    ishadow.rotation.x = -Math.PI / 2;
    ishadow.position.y = 0.04;
    group.add(ishadow);

    const foam = new THREE.Mesh(
      this._geo(new THREE.RingGeometry(spec.radius * 0.96, spec.radius * 1.18, 40)),
      new THREE.MeshBasicMaterial({
        color: 0xf2fbff,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    foam.rotation.x = -Math.PI / 2;
    foam.position.y = 0.14;
    group.add(foam);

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

  _displaceIsland(geo, radius, amount) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = pos.getY(i);
      const len = Math.hypot(x, z) || 1;
      const n = Math.sin(x * 0.35 + z * 0.22) * Math.cos(z * 0.31);
      const radial = 1 + n * amount;
      pos.setX(i, (x / len) * len * radial);
      pos.setZ(i, (z / len) * len * radial);
      if (y > 0) pos.setY(i, y + n * amount * radius * 0.04);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  _addPalm(parent, x, y, z) {
    const h = 3.4 + Math.random() * 1.2;
    const lean = (Math.random() - 0.5) * 0.28;
    const trunk = new THREE.Mesh(
      this._geo(new THREE.CylinderGeometry(0.12, 0.22, h, 7)),
      this._mat({ color: 0x9a6840, flatShading: true, roughness: 0.95 }),
    );
    trunk.position.set(x, y + h * 0.5, z);
    trunk.rotation.z = lean;
    trunk.castShadow = true;
    parent.add(trunk);

    const crownY = y + h - 0.15;
    const crownX = x + Math.sin(lean) * h * 0.45;
    const leafMat = this._mat({ color: 0x2f9a48, flatShading: true, roughness: 0.85 });
    const leafDark = this._mat({ color: 0x247a38, flatShading: true, roughness: 0.9 });
    for (let i = 0; i < 8; i++) {
      const leaf = new THREE.Mesh(
        this._geo(new THREE.ConeGeometry(0.38, 2.2, 5)),
        i % 2 ? leafDark : leafMat,
      );
      const pivot = new THREE.Group();
      pivot.position.set(crownX, crownY, z);
      pivot.rotation.y = (i / 8) * Math.PI * 2;
      leaf.position.set(0, 0.1, 0.85);
      leaf.rotation.x = 0.95 + Math.random() * 0.25;
      leaf.castShadow = true;
      pivot.add(leaf);
      parent.add(pivot);
    }
    const crown = new THREE.Mesh(
      this._geo(new THREE.SphereGeometry(0.35, 6, 5)),
      leafMat,
    );
    crown.position.set(crownX, crownY + 0.1, z);
    parent.add(crown);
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
      this._geo(new THREE.TorusGeometry(4.2, 0.18, 12, 40)),
      this._mat({
        color: 0x8ef7ff,
        emissive: 0x35d8ff,
        emissiveIntensity: 1.05,
        roughness: 0.22,
        metalness: 0.55,
      }),
    );
    torus.castShadow = false;
    group.add(torus);

    const inner = new THREE.Mesh(
      this._geo(new THREE.TorusGeometry(4.2, 0.06, 8, 40)),
      this._mat({
        color: 0xffffff,
        emissive: 0xaaf6ff,
        emissiveIntensity: 0.8,
        roughness: 0.15,
        metalness: 0.3,
      }),
    );
    inner.castShadow = false;
    group.add(inner);

    const glow = new THREE.PointLight(0x55e0ff, 0.9, 22);
    group.add(glow);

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

    // Live ocean swell + drifting ripple texture
    if (this.ocean && this._oceanBase) {
      const pos = this.ocean.geometry.attributes.position;
      const t = this._clock;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const base = this._oceanBase[i];
        pos.setZ(
          i,
          base +
            Math.sin(x * 0.05 + t * 1.1) * 0.22 +
            Math.cos(y * 0.04 + t * 0.85) * 0.18,
        );
      }
      pos.needsUpdate = true;
      if (((t * 10) | 0) % 3 === 0) this.ocean.geometry.computeVertexNormals();
      const map = this.ocean.material.map;
      if (map) {
        map.offset.x = (t * 0.012) % 1;
        map.offset.y = (t * 0.008) % 1;
      }
    }

    for (const cloud of this.clouds) {
      cloud.position.x += cloud.userData.drift * dt * 0.35;
      if (cloud.position.x > 220) cloud.position.x = -220;
      cloud.position.y = cloud.userData.baseY + Math.sin(this._clock * 0.4 + cloud.position.z) * 1.2;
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
    for (const cloud of this.clouds) {
      this.scene.remove(cloud);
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
    this.clouds.length = 0;
    this._groundSamples.length = 0;
  }
}
