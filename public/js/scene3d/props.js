import * as THREE from 'three';
import { getCardTexture, getCardBackTexture } from './textures.js';

const chipGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.0085, 24);
const inlayGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.0092, 20);
const spotGeo = new THREE.BoxGeometry(0.0085, 0.009, 0.07);
const cardGeo = new THREE.BoxGeometry(0.18, 0.0055, 0.252);

const chipInlayCache = new Map();
function getChipInlayTexture(label, colorHex) {
  const key = `${label}:${colorHex}`;
  if (chipInlayCache.has(key)) return chipInlayCache.get(key);

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#e5dfd1';
  ctx.fillRect(0, 0, 128, 128);

  const hexStr = `#${colorHex.toString(16).padStart(6, '0')}`;
  ctx.strokeStyle = hexStr;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = `900 ${label.length >= 4 ? 28 : label.length === 3 ? 34 : 40}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 66);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  chipInlayCache.set(key, tex);
  return tex;
}

export function createChipStack(count, seat, options = {}) {
  const group = new THREE.Group();
  const baseColor = options.color ?? (seat === 1 ? 0xc59b27 : 0x0369a1);
  const label = options.label ?? '';
  const spotColor = baseColor === 0x111827 ? 0xd4af37 : seat === 1 ? 0xfef3c7 : 0x38bdf8;

  const baseMat = new THREE.MeshPhysicalMaterial({
    color: baseColor,
    roughness: 0.36,
    metalness: 0.16,
    clearcoat: 0.25,
  });
  const spotMat = new THREE.MeshStandardMaterial({
    color: spotColor,
    roughness: 0.4,
    metalness: 0.12,
  });
  const inlayMat = label
    ? new THREE.MeshStandardMaterial({ map: getChipInlayTexture(label, baseColor), roughness: 0.85 })
    : new THREE.MeshStandardMaterial({ color: 0xe5dfd1, roughness: 0.85 });

  // Ground contact AO shadow disc under each chip stack
  const aoDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.044, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false })
  );
  aoDisc.rotation.x = -Math.PI / 2;
  aoDisc.position.y = 0.001;
  group.add(aoDisc);

  const stackHeight = Math.min(12, Math.max(1, count));
  for (let i = 0; i < stackHeight; i++) {
    const y = i * 0.0098 + 0.0045;
    const chip = new THREE.Mesh(chipGeo, baseMat);
    chip.position.y = y;
    chip.castShadow = true;
    chip.receiveShadow = true;
    group.add(chip);

    // Recessed center clay inlay showing the chip denomination (1K, 500, 100, etc.)
    const inlay = new THREE.Mesh(inlayGeo, inlayMat);
    inlay.position.y = y;
    inlay.rotation.y = Math.PI / 2;
    inlay.castShadow = true;
    group.add(inlay);

    // 3 intersecting edge-spot bars (6 edge stripes around circumference)
    const rotOffset = i * 0.38;
    for (let s = 0; s < 3; s++) {
      const bar = new THREE.Mesh(spotGeo, spotMat);
      bar.position.y = y;
      bar.rotation.y = rotOffset + (s * Math.PI) / 3;
      bar.castShadow = true;
      group.add(bar);
    }
  }
  return group;
}

export class Card3D {
  constructor(cardData, startPos) {
    const backTex = getCardBackTexture();
    const frontTex = cardData.hidden ? backTex : getCardTexture(cardData.suit, cardData.rank);

    const edgeMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cb, roughness: 0.7 });
    const topMat = new THREE.MeshStandardMaterial({
      map: frontTex,
      roughness: 0.88,
      metalness: 0.0,
    });
    const bottomMat = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.72,
      metalness: 0.04,
    });

    this.mesh = new THREE.Mesh(cardGeo, [edgeMat, edgeMat, topMat, bottomMat, edgeMat, edgeMat]);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.position.copy(startPos);

    this.targetPos = startPos.clone();
    this.targetRotX = cardData.hidden ? Math.PI : 0.72;
    this.targetRotY = 0;
    this.mesh.rotation.x = Math.PI;
    this.hidden = Boolean(cardData.hidden);
    this.key = cardData.hidden ? 'hidden' : `${cardData.suit}:${cardData.rank}`;
    this.dealProgress = 0;
    this.startPos = startPos.clone();
  }

  setCardFace(cardData) {
    const newKey = cardData.hidden ? 'hidden' : `${cardData.suit}:${cardData.rank}`;
    if (newKey === this.key) return;
    this.key = newKey;
    this.hidden = Boolean(cardData.hidden);
    const backTex = getCardBackTexture();
    const frontTex = cardData.hidden ? backTex : getCardTexture(cardData.suit, cardData.rank);
    this.mesh.material[2].map = frontTex;
    this.mesh.material[2].needsUpdate = true;
    this.targetRotX = cardData.hidden ? Math.PI : 0.72;
  }

  setTarget(pos, rotY = 0, faceDown = false, tiltX = 0.72) {
    if (!this.targetPos.equals(pos)) {
      this.startPos.copy(this.mesh.position);
      this.dealProgress = 0;
    }
    this.targetPos.copy(pos);
    this.targetRotY = rotY;
    this.targetRotX = faceDown ? Math.PI : tiltX;
  }

  update(dt) {
    this.dealProgress = Math.min(1, this.dealProgress + dt * 2.4);
    const ease = 1 - Math.pow(1 - this.dealProgress, 3);

    // Parabolic flight arc from shoe/previous spot onto the table
    const arcY = Math.sin(ease * Math.PI) * 0.16;
    const pos = new THREE.Vector3().lerpVectors(this.startPos, this.targetPos, ease);
    pos.y += arcY;

    // Smooth flip with extra lift when turning 180° from face-down to tilted face-up
    const k = Math.min(1, dt * 8.5);
    const nextRotX = THREE.MathUtils.lerp(this.mesh.rotation.x, this.targetRotX, k);
    const flipLift = Math.max(0, Math.sin(Math.min(Math.PI, Math.max(0, nextRotX - this.targetRotX)))) * 0.06;
    pos.y += flipLift;

    this.mesh.position.copy(pos);
    this.mesh.rotation.order = 'YXZ';
    this.mesh.rotation.x = nextRotX;
    this.mesh.rotation.y = THREE.MathUtils.lerp(this.mesh.rotation.y, this.targetRotY, k);
    // Subtle bank roll while flying through the air
    this.mesh.rotation.z = Math.sin(ease * Math.PI) * 0.18;
  }
}

export function createCardShoe() {
  const shoe = new THREE.Group();
  const woodMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b180c,
    roughness: 0.25,
    metalness: 0.14,
    clearcoat: 0.6,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.2, metalness: 0.9 });
  const acrylicMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.82,
    clearcoat: 1.0,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.34), woodMat);
  body.position.y = 0.055;
  body.castShadow = true;
  shoe.add(body);

  const lip = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.014, 0.025), brassMat);
  lip.position.set(0, 0.01, 0.17);
  shoe.add(lip);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.24), acrylicMat);
  deck.position.set(0, 0.06, 0.03);
  shoe.add(deck);

  return shoe;
}

export function createDiscardTray() {
  const tray = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.22, metalness: 0.88 });
  const acrylicMat = new THREE.MeshPhysicalMaterial({
    color: 0x94a3b8,
    roughness: 0.1,
    transparent: true,
    opacity: 0.35,
    clearcoat: 1.0,
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.18), brassMat);
  base.position.y = 0.006;
  tray.add(base);
  for (const sx of [-0.066, 0.066]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.09, 0.17), acrylicMat);
    wall.position.set(sx, 0.05, 0);
    tray.add(wall);
  }
  return tray;
}
