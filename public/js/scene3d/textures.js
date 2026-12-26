import * as THREE from 'three';

const cardTexCache = new Map();
let cardBackTex = null;

function addFeltNoise(ctx, w, h, alpha = 0.05) {
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 1.4})`;
    ctx.fillRect(x, y, 2, 2);
  }
}

export function createCarpetTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#240b12';
  ctx.fillRect(0, 0, 512, 512);

  // Monte Carlo gold diamond trellis
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.24)';
  ctx.lineWidth = 3;
  const step = 64;
  for (let x = -512; x < 1024; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 512, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x + 512, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  // Subtle emerald medallions at intersections
  ctx.fillStyle = 'rgba(16, 78, 56, 0.45)';
  for (let y = 0; y <= 512; y += step) {
    for (let x = 0; x <= 512; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  addFeltNoise(ctx, 512, 512, 0.04);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMahoganyTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#3a180c');
  grad.addColorStop(0.5, '#4e2212');
  grad.addColorStop(1, '#2a1007');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 180; i++) {
    const y = Math.random() * 512;
    ctx.strokeStyle = Math.random() > 0.5 ? 'rgba(20, 6, 2, 0.25)' : 'rgba(120, 55, 25, 0.14)';
    ctx.lineWidth = 1 + Math.random() * 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + (Math.random() - 0.5) * 18, 340, y + (Math.random() - 0.5) * 18, 512, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMarbleTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#1b2026';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 28; i++) {
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(212, 175, 55, 0.22)' : 'rgba(226, 232, 240, 0.12)';
    ctx.lineWidth = 0.8 + Math.random() * 2;
    ctx.beginPath();
    let x = Math.random() * 512;
    let y = 0;
    ctx.moveTo(x, y);
    while (y < 512) {
      y += 28;
      x += (Math.random() - 0.5) * 44;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLoungeFeltTexture() {
  const c = document.createElement('canvas');
  c.width = 1600;
  c.height = 1600;
  const ctx = c.getContext('2d');

  const g = ctx.createRadialGradient(800, 800, 90, 800, 800, 820);
  g.addColorStop(0, '#14583f');
  g.addColorStop(0.7, '#0b3827');
  g.addColorStop(1, '#061d14');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1600, 1600);

  ctx.strokeStyle = '#e5c158';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(800, 800, 670, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(229, 193, 88, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(800, 800, 530, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#fde68a';
  ctx.font = '800 64px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('THE VELVET CLUB', 800, 1140);
  ctx.font = '700 32px Cinzel, Georgia, serif';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('CHOOSE A GAME ON THE TABLE', 800, 1205);
  ctx.restore();

  addFeltNoise(ctx, 1600, 1600, 0.04);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

export function createBlackjackFeltTexture() {
  const c = document.createElement('canvas');
  c.width = 2100;
  c.height = 1350;
  const ctx = c.getContext('2d');

  const g = ctx.createRadialGradient(1050, 480, 90, 1050, 675, 1120);
  g.addColorStop(0, '#14583f');
  g.addColorStop(0.65, '#0a3626');
  g.addColorStop(1, '#051c13');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 2100, 1350);

  // Curved Blackjack banner arc
  ctx.strokeStyle = '#e5c158';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(1050, 390, 585, 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(1050, 390, 675, 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.9)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#fde68a';
  ctx.font = '800 54px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('BLACKJACK PAYS 3 TO 2', 1050, 495);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 34px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('DEALER MUST HIT TO 16 • STANDS ON ALL 17s', 1050, 558);
  ctx.restore();

  const drawSpot = (x, y, label) => {
    ctx.strokeStyle = '#f3d97d';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(x, y, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(212, 175, 55, 0.16)';
    ctx.fill();

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = '#fef08a';
    ctx.font = '800 28px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y + 10);
    ctx.restore();
  };

  drawSpot(1050, 998, 'YOUR BET');
  drawSpot(1560, 668, 'FRIEND');

  addFeltNoise(ctx, 2100, 1350, 0.04);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

export function createBaccaratFeltTexture() {
  const c = document.createElement('canvas');
  c.width = 2100;
  c.height = 1350;
  const ctx = c.getContext('2d');

  const g = ctx.createRadialGradient(1050, 675, 90, 1050, 675, 1110);
  g.addColorStop(0, '#14583f');
  g.addColorStop(0.7, '#0a3626');
  g.addColorStop(1, '#051c13');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 2100, 1350);

  ctx.strokeStyle = 'rgba(229, 193, 88, 0.78)';
  ctx.lineWidth = 7;
  ctx.strokeRect(120, 105, 1860, 1140);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.9)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#fde68a';
  ctx.font = '800 50px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('PUNTO BANCO BACCARAT', 1050, 315);
  ctx.restore();

  const zones = [
    { x: 240, w: 495, title: 'PLAYER', sub: 'PAYS 1 : 1', accent: '#93c5fd' },
    { x: 802, w: 495, title: 'TIE', sub: 'PAYS 8 : 1', accent: '#86efac' },
    { x: 1365, w: 495, title: 'BANKER', sub: 'PAYS 0.95 : 1', accent: '#fca5a5' },
  ];

  for (const z of zones) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.strokeStyle = '#f3d97d';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(z.x, 818, z.w, 315, 26);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.92)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = z.accent;
    ctx.font = '800 60px Cinzel, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(z.title, z.x + z.w / 2, 952);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 32px "JetBrains Mono", monospace';
    ctx.fillText(z.sub, z.x + z.w / 2, 1022);
    ctx.restore();
  }

  addFeltNoise(ctx, 2100, 1350, 0.04);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

const RED_NUMS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export function createPlainBaizeTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');

  const g = ctx.createRadialGradient(512, 512, 80, 512, 512, 580);
  g.addColorStop(0, '#14583f');
  g.addColorStop(0.7, '#0b3a29');
  g.addColorStop(1, '#062117');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 1024);

  addFeltNoise(ctx, 1024, 1024, 0.05);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Draw ultra-sharp 2800x1280 European Roulette felt grid with clean spacing and zero overlap.
 */
export function createRouletteFeltTexture() {
  const c = document.createElement('canvas');
  c.width = 2800;
  c.height = 1280;
  const ctx = c.getContext('2d');

  const g = ctx.createRadialGradient(1400, 640, 120, 1400, 640, 1500);
  g.addColorStop(0, '#14583f');
  g.addColorStop(0.75, '#0b3a29');
  g.addColorStop(1, '#07271c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 2800, 1280);
  addFeltNoise(ctx, 2800, 1280, 0.045);

  const padX = 80;
  const padY = 80;
  const totalW = 2640;
  const totalH = 1120;
  const colW = totalW / 14;
  const rowH = totalH / 5;

  const drawBox = (col, row, colSpan, rowSpan, bg, label, textColor = '#ffffff', fontSize = 58) => {
    const x = padX + col * colW;
    const y = padY + row * rowH;
    const w = colSpan * colW;
    const h = rowSpan * rowH;

    ctx.fillStyle = bg;
    ctx.fillRect(x + 5, y + 5, w - 10, h - 10);
    ctx.strokeStyle = '#f3d97d';
    ctx.lineWidth = 7;
    ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = textColor;
    ctx.font = `900 ${fontSize}px "Plus Jakarta Sans", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 2);
    ctx.restore();
  };

  // 0
  drawBox(0, 0, 1, 3, '#15803d', '0', '#ffffff', 72);

  // Numbers 1..36 (deep rich crimson #8b1111 so ACES Filmic keeps red vivid!)
  const rows = [
    [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36],
    [2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35],
    [1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34],
  ];
  rows.forEach((nums, rIdx) => {
    nums.forEach((n, cIdx) => {
      const bg = RED_NUMS.has(n) ? '#8b1111' : '#0f172a';
      drawBox(cIdx + 1, rIdx, 1, 1, bg, String(n), '#ffffff', 58);
    });
  });

  // Columns
  drawBox(13, 0, 1, 1, '#093022', '2:1', '#fef08a', 48);
  drawBox(13, 1, 1, 1, '#093022', '2:1', '#fef08a', 48);
  drawBox(13, 2, 1, 1, '#093022', '2:1', '#fef08a', 48);

  // Dozens
  drawBox(1, 3, 4, 1, '#093022', '1st 12', '#fef08a', 54);
  drawBox(5, 3, 4, 1, '#093022', '2nd 12', '#fef08a', 54);
  drawBox(9, 3, 4, 1, '#093022', '3rd 12', '#fef08a', 54);

  // Even-money
  drawBox(1, 4, 2, 1, '#093022', '1–18', '#ffffff', 50);
  drawBox(3, 4, 2, 1, '#093022', 'EVEN', '#ffffff', 46);
  drawBox(5, 4, 2, 1, '#8b1111', 'RED', '#ffffff', 50);
  drawBox(7, 4, 2, 1, '#111827', 'BLACK', '#ffffff', 46);
  drawBox(9, 4, 2, 1, '#093022', 'ODD', '#ffffff', 50);
  drawBox(11, 4, 2, 1, '#093022', '19–36', '#ffffff', 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

const SUIT_SYM = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' };

export function getCardTexture(suit, rank) {
  const key = `${suit}:${rank}`;
  if (cardTexCache.has(key)) return cardTexCache.get(key);

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 720;
  const ctx = c.getContext('2d');

  // Satin warm-ivory card stock (prevents ACES Filmic spotlight glare washout)
  ctx.fillStyle = '#e7e2d6';
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 704, 34);
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 7;
  ctx.stroke();

  const isRed = suit === 'hearts' || suit === 'diamonds';
  const color = isRed ? '#8f0a0a' : '#090d16';
  const sym = SUIT_SYM[suit] || '♠';

  ctx.fillStyle = color;
  ctx.font = '900 108px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(rank, 78, 118);
  ctx.font = '86px Arial, sans-serif';
  ctx.fillText(sym, 78, 198);

  // Huge center emblem + subtle rank watermark for instant readability from across table
  ctx.font = '230px Arial, sans-serif';
  ctx.fillText(sym, 256, 430);

  // Bottom inverted corner
  ctx.save();
  ctx.translate(512, 720);
  ctx.rotate(Math.PI);
  ctx.font = '900 108px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(rank, 78, 118);
  ctx.font = '86px Arial, sans-serif';
  ctx.fillText(sym, 78, 198);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  cardTexCache.set(key, tex);
  return tex;
}

export function getCardBackTexture() {
  if (cardBackTex) return cardBackTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 360;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.roundRect(4, 4, 248, 352, 18);
  ctx.fill();

  ctx.fillStyle = '#7f1d1d';
  ctx.beginPath();
  ctx.roundRect(14, 14, 228, 332, 12);
  ctx.fill();

  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 208, 312);

  // Crosshatch pattern
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.25)';
  ctx.lineWidth = 2;
  for (let i = -300; i < 400; i += 22) {
    ctx.beginPath();
    ctx.moveTo(24, i);
    ctx.lineTo(232, i + 208);
    ctx.stroke();
  }

  ctx.fillStyle = '#f3d97d';
  ctx.font = '72px serif';
  ctx.textAlign = 'center';
  ctx.fillText('♠', 128, 202);

  cardBackTex = new THREE.CanvasTexture(c);
  cardBackTex.colorSpace = THREE.SRGBColorSpace;
  return cardBackTex;
}

export function createNameplateSprite(title, subtitle = '', accent = '#f3d97d') {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 210;
  const ctx = c.getContext('2d');

  ctx.fillStyle = 'rgba(7, 11, 16, 0.94)';
  ctx.beginPath();
  ctx.roundRect(16, 16, 736, 178, 36);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 58px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 384, subtitle ? 94 : 122);

  if (subtitle) {
    ctx.fillStyle = accent;
    ctx.font = '800 44px "JetBrains Mono", monospace';
    ctx.fillText(subtitle, 384, 158);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.88, 0.24, 1);
  sprite.userData.canvas = c;
  sprite.userData.ctx = ctx;
  sprite.userData.tex = tex;
  sprite.userData.accent = accent;
  return sprite;
}

export function updateNameplateSprite(sprite, title, subtitle = '', accent = null) {
  if (!sprite) return;
  const { canvas, ctx, tex } = sprite.userData;
  const col = accent || sprite.userData.accent || '#f3d97d';
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(7, 11, 16, 0.94)';
  ctx.beginPath();
  ctx.roundRect(16, 16, 736, 178, 36);
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 58px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 384, subtitle ? 94 : 122);

  if (subtitle) {
    ctx.fillStyle = col;
    ctx.font = '800 44px "JetBrains Mono", monospace';
    ctx.fillText(subtitle, 384, 158);
  }
  tex.needsUpdate = true;
}

export function createLeatherBumpTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 100 + Math.floor(Math.random() * 55);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

const WHEEL_ORDER_TEX = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

export function createRouletteWheelRingTexture() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 2048;
  const ctx = c.getContext('2d');
  const cx = 1024;
  const cy = 1024;
  const slice = (Math.PI * 2) / WHEEL_ORDER_TEX.length;

  ctx.fillStyle = '#140c08';
  ctx.fillRect(0, 0, 2048, 2048);

  WHEEL_ORDER_TEX.forEach((num, idx) => {
    const mid = idx * slice - Math.PI / 2;
    const start = mid - slice / 2;
    const end = mid + slice / 2;

    // Outer number ring + inner pocket ring
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 995, start, end);
    ctx.closePath();
    ctx.fillStyle = num === 0 ? '#15803d' : RED_NUMS.has(num) ? '#b91c1c' : '#111827';
    ctx.fill();

    ctx.strokeStyle = '#e5c158';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Pocket separator ring between numbers (outer) and ball pockets (inner)
    ctx.beginPath();
    ctx.arc(cx, cy, 800, start, end);
    ctx.strokeStyle = '#f3d97d';
    ctx.lineWidth = 6;
    ctx.stroke();

    // Crisp number label with clear margin inside outer ring
    ctx.save();
    ctx.translate(cx + Math.cos(mid) * 896, cy + Math.sin(mid) * 896);
    ctx.rotate(mid + Math.PI / 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(num), 0, 0);
    ctx.restore();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

export function createArtworkTexture(variant = 0) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 360;
  const ctx = c.getContext('2d');

  const palettes = [
    ['#1e1b4b', '#be185d', '#f59e0b'],
    ['#064e3b', '#0f766e', '#fcd34d'],
    ['#3b0764', '#9f1239', '#fbbf24'],
  ];
  const [c1, c2, c3] = palettes[variant % palettes.length];
  const g = ctx.createLinearGradient(0, 0, 512, 360);
  g.addColorStop(0, c1);
  g.addColorStop(0.6, c2);
  g.addColorStop(1, '#090d14');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 360);

  // Abstract Monte Carlo gold geometric sunburst / suit motif
  ctx.strokeStyle = c3;
  ctx.lineWidth = 3;
  for (let r = 40; r <= 200; r += 36) {
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(256, 180, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = c3;
  ctx.font = '120px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(['♠', '♦', '♥'][variant % 3], 256, 185);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
