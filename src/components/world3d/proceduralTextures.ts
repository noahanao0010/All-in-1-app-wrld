import * as THREE from 'three';

function createCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context for procedural texture.');
  }
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, anisotropy));
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic pseudo-random helper so textures look crisp & reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ProceduralTexturePack {
  grass: THREE.CanvasTexture;
  cobble: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  shinglesAmber: THREE.CanvasTexture;
  shinglesCobalt: THREE.CanvasTexture;
  shinglesTeal: THREE.CanvasTexture;
  shinglesSlate: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  botFace: THREE.CanvasTexture;
  skyDay: THREE.CanvasTexture;
  skyGolden: THREE.CanvasTexture;
  waterRipple: THREE.CanvasTexture;
  dispose: () => void;
}

function makeGrassTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  const rand = mulberry32(42);
  ctx.fillStyle = '#4C9240';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle pixel-meadow turf patches for cozy 16-bit warmth
  for (let i = 0; i < 650; i++) {
    const x = Math.floor(rand() * 64) * 4;
    const y = Math.floor(rand() * 64) * 4;
    const pick = rand();
    ctx.fillStyle = pick < 0.35 ? '#418337' : pick < 0.7 ? '#5BA34D' : '#6BAF57';
    ctx.fillRect(x, y, 4, 4);
  }
  for (let i = 0; i < 60; i++) {
    const x = Math.floor(rand() * 252);
    const y = Math.floor(rand() * 252);
    ctx.fillStyle = rand() > 0.4 ? '#E8F2C6' : '#F4D573';
    ctx.fillRect(x, y, 3, 3);
  }
  return finalizeTexture(canvas, anisotropy, 6, 6, true);
}

function makeCobbleTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  const rand = mulberry32(99);
  ctx.fillStyle = '#C9BFA8';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const cols = 6;
  const h = 256 / rows;
  const w = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : w * 0.5;
    for (let c = -1; c <= cols; c++) {
      const shade = Math.floor(218 + (rand() - 0.5) * 28);
      ctx.fillStyle = `rgb(${shade}, ${shade - 8}, ${shade - 22})`;
      ctx.fillRect(c * w + offset + 3, r * h + 3, w - 6, h - 6);
    }
  }
  return finalizeTexture(canvas, anisotropy, 2, 2, true);
}

function makeWoodTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  const rand = mulberry32(17);
  ctx.fillStyle = '#8B5A38';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    const tone = Math.floor((rand() - 0.5) * 18);
    ctx.fillStyle = `rgb(${139 + tone}, ${90 + tone}, ${56 + Math.floor(tone * 0.6)})`;
    ctx.fillRect(0, y, 256, 30);
    ctx.fillStyle = '#633D22';
    ctx.fillRect(0, y + 30, 256, 2);
  }
  return finalizeTexture(canvas, anisotropy, 1, 1, true);
}

function makeShinglesTexture(
  anisotropy: number,
  baseHex: string,
  lightHex: string,
  darkHex: string,
  seed: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  const rand = mulberry32(seed);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 10; row++) {
    const y = row * 26;
    const offset = row % 2 === 0 ? 0 : 16;
    for (let col = -1; col < 9; col++) {
      const x = col * 32 + offset;
      ctx.fillStyle = rand() > 0.5 ? lightHex : baseHex;
      ctx.fillRect(x + 2, y + 2, 28, 22);
      ctx.fillStyle = darkHex;
      ctx.fillRect(x, y + 24, 32, 2);
    }
  }
  return finalizeTexture(canvas, anisotropy, 2, 2, true);
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(20, 32, 26, 0.55)');
  grad.addColorStop(0.55, 'rgba(20, 32, 26, 0.22)');
  grad.addColorStop(1, 'rgba(20, 32, 26, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeBotFaceTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  ctx.fillStyle = '#1E2A38';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle CRT scanline border
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 228, 228);
  // Friendly glowing pixel eyes
  ctx.fillStyle = '#7DD3FC';
  ctx.fillRect(62, 78, 34, 42);
  ctx.fillRect(160, 78, 34, 42);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(68, 84, 12, 12);
  ctx.fillRect(166, 84, 12, 12);
  // Rosy cheeks
  ctx.fillStyle = '#FDBA74';
  ctx.fillRect(42, 134, 24, 14);
  ctx.fillRect(190, 134, 24, 14);
  // Warm smile
  ctx.fillStyle = '#7DD3FC';
  ctx.fillRect(92, 166, 72, 14);
  ctx.fillRect(78, 152, 16, 16);
  ctx.fillRect(162, 152, 16, 16);
  return finalizeTexture(canvas, anisotropy, 1, 1, true);
}

function makeSkyGradientTexture(top: string, mid: string, horizon: string): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, top);
  grad.addColorStop(0.48, mid);
  grad.addColorStop(0.76, horizon);
  grad.addColorStop(1, horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeWaterRippleTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  const rand = mulberry32(314);
  ctx.fillStyle = '#2EA2B8';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 140; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 14 + rand() * 28;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(186, 242, 255, 0.25)' : 'rgba(20, 114, 140, 0.24)';
    ctx.fillRect(x, y, w, 4);
  }
  return finalizeTexture(canvas, anisotropy, 10, 10, true);
}

export function createProceduralTexturePack(maxAnisotropy: number): ProceduralTexturePack {
  const grass = makeGrassTexture(maxAnisotropy);
  const cobble = makeCobbleTexture(maxAnisotropy);
  const wood = makeWoodTexture(maxAnisotropy);
  const shinglesAmber = makeShinglesTexture(maxAnisotropy, '#C96A08', '#DA8122', '#8D4905', 11);
  const shinglesCobalt = makeShinglesTexture(maxAnisotropy, '#1D5BD6', '#3B75E8', '#143C91', 22);
  const shinglesTeal = makeShinglesTexture(maxAnisotropy, '#0D8078', '#1B9A91', '#085852', 33);
  const shinglesSlate = makeShinglesTexture(maxAnisotropy, '#4A5568', '#5E6B82', '#333C4B', 44);
  const contactShadow = makeContactShadowTexture();
  const botFace = makeBotFaceTexture(maxAnisotropy);
  const skyDay = makeSkyGradientTexture('#62B2E8', '#B6E0F5', '#E9F4FA');
  const skyGolden = makeSkyGradientTexture('#4266A8', '#D99E7F', '#FCE4C0');
  const waterRipple = makeWaterRippleTexture(maxAnisotropy);

  return {
    grass,
    cobble,
    wood,
    shinglesAmber,
    shinglesCobalt,
    shinglesTeal,
    shinglesSlate,
    contactShadow,
    botFace,
    skyDay,
    skyGolden,
    waterRipple,
    dispose() {
      [
        grass,
        cobble,
        wood,
        shinglesAmber,
        shinglesCobalt,
        shinglesTeal,
        shinglesSlate,
        contactShadow,
        botFace,
        skyDay,
        skyGolden,
        waterRipple,
      ].forEach((t) => t.dispose());
    },
  };
}
