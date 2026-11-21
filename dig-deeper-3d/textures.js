/**
 * Процедурные canvas-текстуры — чтобы блоки и земля не были плоскими цветами.
 */
import * as THREE from 'three';

function makeCanvas(size = 64) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return { canvas: c, ctx: c.getContext('2d') };
}

function toTexture(canvas, { repeat = 1, mag = THREE.NearestFilter } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.magFilter = mag;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function noise(ctx, size, alpha = 0.12) {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() * 255) | 0;
    d[i] = Math.min(255, d[i] + (n - 128) * alpha);
    d[i + 1] = Math.min(255, d[i + 1] + (n - 128) * alpha);
    d[i + 2] = Math.min(255, d[i + 2] + (n - 128) * alpha);
  }
  ctx.putImageData(img, 0, 0);
}

function hexToRgb(hex) {
  return {
    r: (hex >> 16) & 255,
    g: (hex >> 8) & 255,
    b: hex & 255,
  };
}

/** Текстура блока по типу */
export function createBlockTexture(key, baseHex) {
  const size = 64;
  const { canvas, ctx } = makeCanvas(size);
  const { r, g, b } = hexToRgb(baseHex);

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, size, size);

  // Кромочная рамка (воксельный «bevel»)
  ctx.strokeStyle = `rgba(0,0,0,0.22)`;
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, size - 3, size - 3);
  ctx.strokeStyle = `rgba(255,255,255,0.18)`;
  ctx.beginPath();
  ctx.moveTo(3, size - 3);
  ctx.lineTo(3, 3);
  ctx.lineTo(size - 3, 3);
  ctx.stroke();

  if (key === 'grass') {
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(0, size * 0.55, size, size * 0.45);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, 0, size, size * 0.58);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(${20 + Math.random() * 40},${90 + Math.random() * 80},${20 + Math.random() * 30},0.55)`;
      ctx.fillRect(Math.random() * size, Math.random() * size * 0.55, 1 + Math.random() * 2, 3 + Math.random() * 6);
    }
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = `rgba(50,30,10,0.35)`;
      ctx.fillRect(Math.random() * size, size * 0.55 + Math.random() * size * 0.4, 2, 2);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, size - 3, size - 3);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(3, size - 3);
    ctx.lineTo(3, 3);
    ctx.lineTo(size - 3, 3);
    ctx.stroke();
  } else if (key === 'dirt' || key === 'clay') {
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(${40 + Math.random() * 40},${20 + Math.random() * 20},10,0.35)`;
      ctx.fillRect(Math.random() * size, Math.random() * size, 2 + Math.random() * 4, 2);
    }
  } else if (key === 'sand') {
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = `rgba(255,255,220,${0.15 + Math.random() * 0.25})`;
      ctx.fillRect(Math.random() * size, Math.random() * size, 1, 1);
    }
  } else if (key === 'stone' || key === 'obsidian') {
    ctx.strokeStyle = key === 'obsidian' ? 'rgba(180,120,255,0.2)' : 'rgba(0,0,0,0.28)';
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.random() * size, Math.random() * size);
      ctx.lineTo(Math.random() * size, Math.random() * size);
      ctx.stroke();
    }
  } else if (key === 'coal') {
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.arc(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (['iron', 'copper', 'silver', 'gold'].includes(key)) {
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.35})`;
      ctx.beginPath();
      ctx.arc(8 + Math.random() * 48, 8 + Math.random() * 48, 2 + Math.random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (['ruby', 'emerald', 'diamond', 'mythril', 'core'].includes(key)) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(32, 10);
    ctx.lineTo(48, 32);
    ctx.lineTo(32, 54);
    ctx.lineTo(16, 32);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = `rgba(${r},${g},${b},0.55)`;
    ctx.fillRect(24, 24, 16, 16);
  } else if (key === 'magma') {
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = `rgba(255,${80 + Math.random() * 100},20,0.55)`;
      ctx.beginPath();
      ctx.arc(Math.random() * size, Math.random() * size, 2 + Math.random() * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  noise(ctx, size, 0.1);
  return toTexture(canvas, { mag: THREE.NearestFilter });
}

export function createGrassTexture() {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size);
  const base = ctx.createRadialGradient(size * 0.5, size * 0.5, 10, size * 0.5, size * 0.5, size * 0.75);
  base.addColorStop(0, '#4a9c42');
  base.addColorStop(1, '#3a7d36');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // мягкие вариации тона — без жёсткого тайлинга
  for (let i = 0; i < 180; i++) {
    const shade = Math.random();
    ctx.fillStyle = shade > 0.5
      ? `rgba(70,150,60,${0.08 + Math.random() * 0.12})`
      : `rgba(40,90,35,${0.08 + Math.random() * 0.14})`;
    ctx.beginPath();
    ctx.ellipse(
      Math.random() * size,
      Math.random() * size,
      8 + Math.random() * 28,
      6 + Math.random() * 20,
      Math.random() * Math.PI,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(${30 + Math.random() * 50},${100 + Math.random() * 70},${25 + Math.random() * 40},${0.12 + Math.random() * 0.2})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 1, 1 + Math.random() * 2);
  }
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = `rgba(95,65,35,${0.06 + Math.random() * 0.1})`;
    ctx.beginPath();
    ctx.ellipse(Math.random() * size, Math.random() * size, 6 + Math.random() * 14, 4 + Math.random() * 8, Math.random(), 0, Math.PI * 2);
    ctx.fill();
  }
  noise(ctx, size, 0.05);
  return toTexture(canvas, { repeat: 8, mag: THREE.LinearFilter });
}

export function createDirtTexture() {
  const size = 64;
  const { canvas, ctx } = makeCanvas(size);
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = `rgba(${40 + Math.random() * 40},${20 + Math.random() * 20},8,0.4)`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2 + Math.random() * 5, 2);
  }
  noise(ctx, size, 0.12);
  return toTexture(canvas, { repeat: 8, mag: THREE.NearestFilter });
}

export function createSkyTexture() {
  const size = 1024;
  const { canvas, ctx } = makeCanvas(size);
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#4a9fe0');
  g.addColorStop(0.35, '#7ec0ef');
  g.addColorStop(0.62, '#c5dff5');
  g.addColorStop(0.82, '#e8f0f5');
  g.addColorStop(1, '#f0e0c0');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const sun = ctx.createRadialGradient(720, 220, 8, 720, 220, 160);
  sun.addColorStop(0, 'rgba(255,252,230,1)');
  sun.addColorStop(0.25, 'rgba(255,230,160,0.55)');
  sun.addColorStop(1, 'rgba(255,220,140,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 16; i++) {
    const x = Math.random() * size;
    const y = 80 + Math.random() * 320;
    const w = 50 + Math.random() * 90;
    ctx.fillStyle = `rgba(255,255,255,${0.1 + Math.random() * 0.2})`;
    ctx.beginPath();
    ctx.ellipse(x, y, w, w * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + w * 0.35, y + 6, w * 0.7, w * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(canvas, { mag: THREE.LinearFilter });
}

export function createMetalTexture(baseHex = 0x6d7c8f) {
  const size = 64;
  const { canvas, ctx } = makeCanvas(size);
  const { r, g, b } = hexToRgb(baseHex);
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = `rgba(255,255,255,${0.03 + Math.random() * 0.06})`;
    ctx.fillRect(0, y, size, 1);
  }
  noise(ctx, size, 0.08);
  return toTexture(canvas, { mag: THREE.LinearFilter });
}
