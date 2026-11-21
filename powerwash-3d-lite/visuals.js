import * as THREE from 'three';

/** Procedural canvas helpers for a richer look without external assets. */

export function createSkyDome() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#3a9ad4');
  g.addColorStop(0.35, '#7ec8ea');
  g.addColorStop(0.62, '#b6e0f4');
  g.addColorStop(0.85, '#d8eef8');
  g.addColorStop(1.0, '#eef7fb');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 256);

  const sun = ctx.createRadialGradient(2, 58, 2, 2, 58, 70);
  sun.addColorStop(0, 'rgba(255, 252, 230, 0.95)');
  sun.addColorStop(0.35, 'rgba(255, 236, 180, 0.4)');
  sun.addColorStop(1, 'rgba(255, 230, 160, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 4, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;

  const geo = new THREE.SphereGeometry(60, 24, 16);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const dome = new THREE.Mesh(geo, mat);
  dome.name = 'skyDome';
  return dome;
}

export function createGrassTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6fa052';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const shade = 90 + Math.random() * 70;
    ctx.fillStyle = `rgba(${50 + (Math.random() * 40) | 0},${shade | 0},${40 + (Math.random() * 30) | 0},${0.35 + Math.random() * 0.45})`;
    ctx.fillRect(x, y, 1 + Math.random() * 2.5, 3 + Math.random() * 5);
  }
  for (let i = 0; i < 55; i++) {
    ctx.beginPath();
    ctx.fillStyle = `rgba(110, 150, 60, ${0.1 + Math.random() * 0.16})`;
    ctx.arc(Math.random() * size, Math.random() * size, 10 + Math.random() * 28, 0, Math.PI * 2);
    ctx.fill();
  }
  // Occasional dry patches
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.fillStyle = `rgba(150, 140, 70, ${0.08 + Math.random() * 0.1})`;
    ctx.ellipse(Math.random() * size, Math.random() * size, 12 + Math.random() * 20, 6 + Math.random() * 10, Math.random(), 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = 4;
  return tex;
}

export function createAsphaltTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6d737a';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2200; i++) {
    const v = 90 + Math.random() * 50;
    ctx.fillStyle = `rgba(${v},${v},${v + 4},${0.15 + Math.random() * 0.25})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 1, 1);
  }
  for (let i = 0; i < 12; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rg = ctx.createRadialGradient(x, y, 2, x, y, 20 + Math.random() * 30);
    rg.addColorStop(0, 'rgba(40, 50, 60, 0.22)');
    rg.addColorStop(1, 'rgba(40, 50, 60, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, size, size);
  }
  ctx.strokeStyle = 'rgba(245, 240, 220, 0.75)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 4; i++) {
    const x = 40 + i * 50;
    ctx.beginPath();
    ctx.moveTo(x, 30);
    ctx.lineTo(x, size - 30);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createClouds() {
  const group = new THREE.Group();
  group.name = 'clouds';
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    fog: false,
  });
  for (let i = 0; i < 11; i++) {
    const cloud = new THREE.Group();
    const blobs = 4 + (i % 3);
    for (let b = 0; b < blobs; b++) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(1.1 + Math.random() * 1.4, 8, 6), mat);
      mesh.position.set((b - 1.5) * 1.35 + Math.random() * 0.4, Math.random() * 0.5, Math.random() * 0.6);
      mesh.scale.set(1.1 + Math.random() * 0.6, 0.5 + Math.random() * 0.28, 0.85);
      cloud.add(mesh);
    }
    const ang = (i / 11) * Math.PI * 2;
    const radius = 14 + (i % 4) * 3.5;
    cloud.position.set(Math.cos(ang) * radius, 8.5 + (i % 3) * 1.2, Math.sin(ang) * radius);
    cloud.userData.drift = 0.018 + Math.random() * 0.025;
    cloud.userData.baseAng = ang;
    cloud.userData.radius = radius;
    group.add(cloud);
  }
  return group;
}
