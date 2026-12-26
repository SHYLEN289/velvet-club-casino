import * as THREE from 'three';
import {
  createMahoganyTexture,
  createLoungeFeltTexture,
  createPlainBaizeTexture,
  createRouletteFeltTexture,
  createBaccaratFeltTexture,
  createBlackjackFeltTexture,
  createNameplateSprite,
  createLeatherBumpTexture,
  createRouletteWheelRingTexture,
} from './textures.js';
import { createChipStack, Card3D, createCardShoe, createDiscardTray } from './props.js';
import { audio } from '../audio.js';
import { computeDynamicChips, decomposeAmountToChips } from '../utils.js';

const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];
const RED_NUMS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

let sharedLeatherBump = null;
function getLeatherBump() {
  if (!sharedLeatherBump) sharedLeatherBump = createLeatherBumpTexture();
  return sharedLeatherBump;
}

function createWhiskeyGlass() {
  const g = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.18, metalness: 0.92 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.05,
    metalness: 0.0,
    transparent: true,
    opacity: 0.36,
    clearcoat: 1.0,
  });
  const whiskeyMat = new THREE.MeshPhysicalMaterial({
    color: 0xb45309,
    emissive: 0x78350f,
    emissiveIntensity: 0.25,
    roughness: 0.1,
    transparent: true,
    opacity: 0.85,
  });

  const holder = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.008, 12, 24), brassMat);
  holder.rotation.x = Math.PI / 2;
  g.add(holder);

  const tumbler = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.088, 20), glassMat);
  tumbler.position.y = 0.044;
  tumbler.castShadow = true;
  g.add(tumbler);

  const drink = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.029, 0.045, 18), whiskeyMat);
  drink.position.y = 0.028;
  g.add(drink);

  const ice = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.022, 0.022),
    new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.65, roughness: 0.1 })
  );
  ice.position.set(0.004, 0.04, 0);
  ice.rotation.set(0.4, 0.6, 0.2);
  g.add(ice);

  return g;
}

function createDealerChipRack() {
  const rack = new THREE.Group();
  const trayMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.32, metalness: 0.7 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.2, metalness: 0.9 });
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.028, 0.17), trayMat);
  tray.position.y = 0.014;
  tray.castShadow = true;
  rack.add(tray);

  const rim = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.008, 0.18), brassMat);
  rim.position.y = 0.026;
  rack.add(rim);

  const colors = [0xd4af37, 0x2563eb, 0xdc2626, 0x16a34a, 0x7c3aed];
  colors.forEach((col, i) => {
    const stack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.044, 18),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.28, metalness: 0.35 })
    );
    stack.rotation.x = Math.PI / 2;
    stack.position.set(-0.16 + i * 0.08, 0.032, 0);
    stack.castShadow = true;
    rack.add(stack);
  });
  return rack;
}

function createTableBase(width, depth, feltTex, isOval = false) {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshPhysicalMaterial({
    map: createMahoganyTexture(),
    roughness: 0.22,
    metalness: 0.12,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
  });
  const leatherMat = new THREE.MeshPhysicalMaterial({
    color: 0x151214,
    roughness: 0.42,
    metalness: 0.06,
    clearcoat: 0.38,
    bumpMap: getLeatherBump(),
    bumpScale: 0.005,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.18,
    metalness: 0.92,
  });
  const feltMat = new THREE.MeshPhysicalMaterial({
    map: feltTex,
    roughness: 0.94,
    metalness: 0.0,
    sheen: 0.12,
    sheenColor: new THREE.Color(0x064e3b),
  });

  // Sculpted H-frame mahogany & brass pedestal legs
  for (const lx of [-width * 0.31, width * 0.31]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 0.68, 24), woodMat);
    leg.position.set(lx, 0.36, 0);
    leg.castShadow = true;
    group.add(leg);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.015, 10, 24), goldMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(lx, 0.66, 0);
    group.add(collar);

    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.33, 0.06, 24), goldMat);
    foot.position.set(lx, 0.03, 0);
    group.add(foot);
  }
  const stretcher = new THREE.Mesh(new THREE.BoxGeometry(width * 0.62, 0.08, 0.11), woodMat);
  stretcher.position.y = 0.2;
  stretcher.castShadow = true;
  group.add(stretcher);

  // Remove washed-out unshadowed local light so real SpotLight shadows stay crisp across the felt
  const footer = null;
  void footer;

  if (isOval) {
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.535, width * 0.535, 0.11, 48), leatherMat);
    rim.scale.set(1, 1, depth / width);
    rim.position.y = 0.735;
    rim.castShadow = true;
    rim.receiveShadow = true;
    group.add(rim);

    const woodSkirt = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.525, width * 0.49, 0.08, 48), woodMat);
    woodSkirt.scale.set(1, 1, depth / width);
    woodSkirt.position.y = 0.665;
    group.add(woodSkirt);

    const goldBezel = new THREE.Mesh(new THREE.TorusGeometry(width * 0.47, 0.013, 12, 48), goldMat);
    goldBezel.rotation.x = Math.PI / 2;
    goldBezel.scale.set(1, depth / width, 1);
    goldBezel.position.y = 0.79;
    group.add(goldBezel);

    const felt = new THREE.Mesh(new THREE.CircleGeometry(width * 0.46, 48), feltMat);
    felt.rotation.x = -Math.PI / 2;
    felt.scale.set(1, depth / width, 1);
    felt.position.y = 0.794;
    felt.receiveShadow = true;
    group.add(felt);
  } else {
    // Carved mahogany apron beneath rail
    const apron = new THREE.Mesh(new THREE.BoxGeometry(width + 0.22, 0.11, depth + 0.22), woodMat);
    apron.position.y = 0.72;
    apron.castShadow = true;
    apron.receiveShadow = true;
    group.add(apron);

    // Plump rounded padded leather bumper rails (Cylinders + Sphere corners)
    const railR = 0.052;
    const halfW = width / 2 + railR * 0.85;
    const halfD = depth / 2 + railR * 0.85;
    const railY = 0.79;

    const topBottomGeo = new THREE.CylinderGeometry(railR, railR, width + railR * 1.7, 16);
    for (const sz of [-halfD, halfD]) {
      const bar = new THREE.Mesh(topBottomGeo, leatherMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, railY, sz);
      bar.castShadow = true;
      bar.receiveShadow = true;
      group.add(bar);
    }

    const leftRightGeo = new THREE.CylinderGeometry(railR, railR, depth + railR * 1.7, 16);
    for (const sx of [-halfW, halfW]) {
      const bar = new THREE.Mesh(leftRightGeo, leatherMat);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(sx, railY, 0);
      bar.castShadow = true;
      bar.receiveShadow = true;
      group.add(bar);
    }

    for (const sx of [-halfW, halfW]) {
      for (const sz of [-halfD, halfD]) {
        const corner = new THREE.Mesh(new THREE.SphereGeometry(railR, 14, 14), leatherMat);
        corner.position.set(sx, railY, sz);
        corner.castShadow = true;
        group.add(corner);
      }
    }

    // Gleaming raised brass inner trim framing the felt
    const trimBars = [
      [width + 0.02, 0.014, 0.016, 0, 0.788, -depth / 2],
      [width + 0.02, 0.014, 0.016, 0, 0.788, depth / 2],
      [0.016, 0.014, depth, -width / 2, 0.788, 0],
      [0.016, 0.014, depth, width / 2, 0.788, 0],
    ];
    for (const [tw, th, td, tx, ty, tz] of trimBars) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), goldMat);
      t.position.set(tx, ty, tz);
      group.add(t);
    }

    // Inset emerald felt surface
    const felt = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), feltMat);
    felt.rotation.x = -Math.PI / 2;
    felt.position.y = 0.782;
    felt.receiveShadow = true;
    group.add(felt);

    // Whiskey tumblers on rail
    const g1 = createWhiskeyGlass();
    g1.position.set(0.56, 0.84, halfD);
    group.add(g1);

    const g2 = createWhiskeyGlass();
    g2.position.set(0.88, 0.84, -halfD);
    group.add(g2);
  }

  return group;
}

function addChipsToMap(chipsGroup, spotPositions, betsBySeat, yourSeat, rackDenoms = [], compact = false) {
  while (chipsGroup.children.length > 0) {
    chipsGroup.remove(chipsGroup.children[0]);
  }
  const scale = compact ? 0.48 : 0.96;
  const colSpacing = compact ? 0.034 : 0.074;
  const seatRowOffset = compact ? 0.022 : 0.044;

  for (const [spot, basePos] of spotPositions.entries()) {
    const hasS1 = betsBySeat[1]?.[spot] && BigInt(betsBySeat[1][spot]) > 0n;
    const hasS2 = betsBySeat[2]?.[spot] && BigInt(betsBySeat[2][spot]) > 0n;

    for (const seat of [1, 2]) {
      const amtStr = betsBySeat[seat]?.[spot];
      if (!amtStr) continue;
      const amt = BigInt(amtStr);
      if (amt <= 0n) continue;

      const stacks = decomposeAmountToChips(amt, rackDenoms);
      const zShift = hasS1 && hasS2 ? (seat === yourSeat ? seatRowOffset : -seatRowOffset) : 0;

      stacks.forEach((st, idx) => {
        const stackMesh = createChipStack(st.count, seat, { color: st.color, label: st.label });
        stackMesh.scale.setScalar(scale);

        // Arrange different denominations side by side cleanly (e.g. 1K | 500 | 100)
        const maxPerRow = compact ? 3 : 5;
        const row = Math.floor(idx / maxPerRow);
        const col = idx % maxPerRow;
        const rowCount = Math.min(maxPerRow, stacks.length - row * maxPerRow);
        const dx = (col - (rowCount - 1) / 2) * colSpacing;
        const dz = row * (compact ? 0.03 : 0.068);

        stackMesh.position.set(basePos.x + dx, basePos.y, basePos.z + zShift + dz);
        chipsGroup.add(stackMesh);
      });
    }
  }
}

/* ==================== LOBBY TABLE ==================== */
export class LobbyTable3D {
  constructor() {
    this.group = new THREE.Group();
    const base = createTableBase(2.1, 1.45, createLoungeFeltTexture(), true);
    this.group.add(base);

    this.interactables = [];
    this.miniWheel = null;

    const specs = [
      { game: 'roulette', x: -0.52, z: 0.02, title: 'ROULETTE', sub: '35:1 Wheel', color: '#22c55e' },
      { game: 'baccarat', x: 0.0, z: -0.1, title: 'BACCARAT', sub: 'Punto Banco', color: '#f59e0b' },
      { game: 'blackjack', x: 0.52, z: 0.02, title: 'BLACKJACK', sub: '3:2 vs Arthur', color: '#38bdf8' },
    ];

    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.92, roughness: 0.18 });

    for (const sp of specs) {
      const ped = new THREE.Group();
      ped.position.set(sp.x, 0.795, sp.z);

      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.21, 0.03, 28),
        new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.25, metalness: 0.7 })
      );
      disc.castShadow = true;
      ped.add(disc);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.01, 10, 32), goldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.015;
      ped.add(ring);

      if (sp.game === 'roulette') {
        const mw = new THREE.Mesh(
          new THREE.CylinderGeometry(0.125, 0.135, 0.04, 32),
          new THREE.MeshStandardMaterial({ map: createRouletteWheelRingTexture(), roughness: 0.35 })
        );
        mw.position.y = 0.04;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.07, 14), goldMat);
        cone.position.y = 0.055;
        mw.add(cone);
        ped.add(mw);
        this.miniWheel = mw;
      } else {
        const c1 = new Card3D({ suit: sp.game === 'baccarat' ? 'hearts' : 'spades', rank: 'A' }, new THREE.Vector3(-0.03, 0.03, 0));
        c1.mesh.rotation.set(0, -0.2, 0);
        c1.mesh.scale.setScalar(0.84);
        const c2 = new Card3D({ suit: 'diamonds', rank: sp.game === 'baccarat' ? '9' : 'K' }, new THREE.Vector3(0.03, 0.035, 0.01));
        c2.mesh.rotation.set(0, 0.22, 0);
        c2.mesh.scale.setScalar(0.84);
        ped.add(c1.mesh, c2.mesh);
      }

      const label = createNameplateSprite(sp.title, sp.sub, sp.color);
      label.scale.set(0.52, 0.145, 1);
      label.position.set(0, 0.24, 0);
      ped.add(label);

      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.32, 16),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = 0.15;
      hit.userData = {
        actionType: 'select_game',
        game: sp.game,
        tooltip: `Sit at ${sp.title} Table`,
        pedestal: ped,
        ring,
      };
      ped.add(hit);
      this.interactables.push(hit);

      this.group.add(ped);
    }
  }

  update(t) {
    if (this.miniWheel) this.miniWheel.rotation.y = t * 1.4;
  }
}

/* ==================== 3D ROULETTE TABLE ==================== */
export class RouletteTable3D {
  constructor() {
    this.group = new THREE.Group();
    // Use clean plain emerald baize on the base table so there is NO duplicate overlapping grid!
    const base = createTableBase(2.48, 1.34, createPlainBaizeTexture(), false);
    this.group.add(base);

    const mahoganyMat = new THREE.MeshPhysicalMaterial({
      map: createMahoganyTexture(),
      roughness: 0.22,
      clearcoat: 0.6,
    });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.18, metalness: 0.92 });

    // Raised Mahogany Wheel Bed on Left
    const bed = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.022, 1.12), mahoganyMat);
    bed.position.set(-0.7, 0.793, 0);
    bed.castShadow = true;
    bed.receiveShadow = true;
    this.group.add(bed);

    // Brass Divider Strip separating wheel well and betting layout
    const divider = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 1.12), brassMat);
    divider.position.set(-0.22, 0.796, 0);
    divider.castShadow = true;
    this.group.add(divider);

    // Raised Betting Felt Pad on Right (clean 2800x1280 layout!)
    const layoutW = 1.36;
    const layoutD = 0.62;
    const layoutX = 0.48;
    const layoutZ = 0.04;

    const feltFrame = new THREE.Mesh(
      new THREE.BoxGeometry(layoutW + 0.03, 0.01, layoutD + 0.03),
      brassMat
    );
    feltFrame.position.set(layoutX, 0.785, layoutZ);
    this.group.add(feltFrame);

    const feltGrid = new THREE.Mesh(
      new THREE.PlaneGeometry(layoutW, layoutD),
      new THREE.MeshPhysicalMaterial({
        map: createRouletteFeltTexture(),
        roughness: 0.92,
        sheen: 0.12,
      })
    );
    feltGrid.rotation.x = -Math.PI / 2;
    feltGrid.position.set(layoutX, 0.791, layoutZ);
    feltGrid.receiveShadow = true;
    this.group.add(feltGrid);

    this.buildWheel(-0.7, 0.804, -0.02);
    this.buildHitGrid(layoutX, layoutZ, layoutW, layoutD);

    // 3D Win Dolly Marker (placed on winning cell after spin!)
    this.dolly = new THREE.Group();
    const dollyBase = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.012, 20), brassMat);
    dollyBase.position.y = 0.006;
    const dollyBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.02, 0.055, 20),
      new THREE.MeshPhysicalMaterial({ color: 0xfef3c7, roughness: 0.12, transparent: true, opacity: 0.88, clearcoat: 1.0 })
    );
    dollyBody.position.y = 0.038;
    dollyBody.castShadow = true;
    const dollyTop = new THREE.Mesh(new THREE.SphereGeometry(0.017, 16, 16), brassMat);
    dollyTop.position.y = 0.072;
    this.dolly.add(dollyBase, dollyBody, dollyTop);
    this.dolly.visible = false;
    this.group.add(this.dolly);

    this.chipsGroup = new THREE.Group();
    this.group.add(this.chipsGroup);

    this.wheelAngle = 0;
    this.ballAngle = 0;
    this.ballRadius = 0.315;
    this.spinAnim = null;
    this.lastPhase = null;
  }

  buildWheel(wx, wy, wz) {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, wy, wz);
    this.group.add(wGroup);

    const woodMat = new THREE.MeshPhysicalMaterial({
      map: createMahoganyTexture(),
      roughness: 0.18,
      metalness: 0.14,
      clearcoat: 0.82,
      clearcoatRoughness: 0.15,
    });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.15, metalness: 0.94 });

    const bowlProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.35, 0.0),
      new THREE.Vector2(0.39, 0.085),
      new THREE.Vector2(0.365, 0.105),
      new THREE.Vector2(0.32, 0.078),
      new THREE.Vector2(0.285, 0.055),
      new THREE.Vector2(0.0, 0.045),
    ];
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlProfile, 48), woodMat);
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    wGroup.add(bowl);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.375, 0.014, 14, 48), goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.102;
    wGroup.add(rim);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const d = new THREE.Mesh(new THREE.OctahedronGeometry(0.013, 0), goldMat);
      d.scale.set(1.2, 0.7, 1.8);
      d.rotation.y = -a;
      d.position.set(Math.sin(a) * 0.335, 0.086, -Math.cos(a) * 0.335);
      wGroup.add(d);
    }

    this.rotor = new THREE.Group();
    this.rotor.position.y = 0.06;
    wGroup.add(this.rotor);

    const rotorDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.286, 56),
      new THREE.MeshStandardMaterial({ map: createRouletteWheelRingTexture(), roughness: 0.3, metalness: 0.08 })
    );
    rotorDisc.rotation.x = -Math.PI / 2;
    rotorDisc.receiveShadow = true;
    this.rotor.add(rotorDisc);

    // 37 raised brass pocket frets cleanly inside pocket track (r=0.19..0.228, leaving outer number ring unobstructed!)
    const slice = (Math.PI * 2) / WHEEL_ORDER.length;
    for (let idx = 0; idx < WHEEL_ORDER.length; idx++) {
      const a = idx * slice - slice / 2;
      const fret = new THREE.Mesh(new THREE.BoxGeometry(0.0035, 0.014, 0.042), goldMat);
      fret.position.set(Math.sin(a) * 0.208, 0.007, -Math.cos(a) * 0.208);
      fret.rotation.y = -a;
      this.rotor.add(fret);
    }

    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.185, 0.055, 36), woodMat);
    cone.position.y = 0.028;
    this.rotor.add(cone);

    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.026, 0.11, 18), goldMat);
    spindle.position.y = 0.075;
    this.rotor.add(spindle);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 16), goldMat);
    finial.position.y = 0.132;
    this.rotor.add(finial);

    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.145, 10), goldMat);
      bar.rotation.z = Math.PI / 2;
      bar.rotation.y = a;
      bar.position.y = 0.105;
      this.rotor.add(bar);

      for (const sign of [-1, 1]) {
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 10), goldMat);
        knob.position.set(Math.cos(a) * sign * 0.075, 0.105, -Math.sin(a) * sign * 0.075);
        this.rotor.add(knob);
      }
    }

    this.ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.0125, 18, 18),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.06, clearcoat: 1.0 })
    );
    this.ball.castShadow = true;
    this.ball.position.set(0, 0.095, -0.315);
    wGroup.add(this.ball);
  }

  buildHitGrid(originX, originZ, feltW, feltD) {
    this.interactables = [];
    this.spotPositions = new Map();

    const padX = 80;
    const padY = 80;
    const totalW = 2640;
    const totalH = 1120;
    const colW = totalW / 14;
    const rowH = totalH / 5;

    const addCell = (spot, label, col, row, colSpan, rowSpan) => {
      const uCenter = (padX + (col + colSpan / 2) * colW) / 2800;
      const vCenter = (padY + (row + rowSpan / 2) * rowH) / 1280;
      const wx = originX + (uCenter - 0.5) * feltW;
      const wz = originZ + (vCenter - 0.5) * feltD;
      const bw = ((colSpan * colW) / 2800) * feltW;
      const bd = ((rowSpan * rowH) / 1280) * feltD;

      this.spotPositions.set(spot, new THREE.Vector3(wx, 0.794, wz));

      const hoverMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(bw * 0.94, bd * 0.92),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.0, depthWrite: false })
      );
      hoverMesh.rotation.x = -Math.PI / 2;
      hoverMesh.position.set(wx, 0.793, wz);
      hoverMesh.userData = {
        actionType: 'roulette_bet',
        spot,
        tooltip: label,
        hoverMesh,
      };
      this.group.add(hoverMesh);
      this.interactables.push(hoverMesh);
    };

    addCell('straight:0', '0 Green • Pays 35:1', 0, 0, 1, 3);
    const rows = [
      [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36],
      [2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35],
      [1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34],
    ];
    rows.forEach((nums, rIdx) => {
      nums.forEach((n, cIdx) => {
        const colName = RED_NUMS.has(n) ? 'Red' : 'Black';
        addCell(`straight:${n}`, `${n} ${colName} • Pays 35:1`, cIdx + 1, rIdx, 1, 1);
      });
    });

    addCell('col3', 'Top Column (2:1) • Pays 2:1', 13, 0, 1, 1);
    addCell('col2', 'Mid Column (2:1) • Pays 2:1', 13, 1, 1, 1);
    addCell('col1', 'Bot Column (2:1) • Pays 2:1', 13, 2, 1, 1);

    addCell('dozen1', '1st 12 (1–12) • Pays 2:1', 1, 3, 4, 1);
    addCell('dozen2', '2nd 12 (13–24) • Pays 2:1', 5, 3, 4, 1);
    addCell('dozen3', '3rd 12 (25–36) • Pays 2:1', 9, 3, 4, 1);

    addCell('low', '1–18 (Low) • Pays 1:1', 1, 4, 2, 1);
    addCell('even', 'EVEN • Pays 1:1', 3, 4, 2, 1);
    addCell('red', 'RED • Pays 1:1', 5, 4, 2, 1);
    addCell('black', 'BLACK • Pays 1:1', 7, 4, 2, 1);
    addCell('odd', 'ODD • Pays 1:1', 9, 4, 2, 1);
    addCell('high', '19–36 (High) • Pays 1:1', 11, 4, 2, 1);
  }

  startSpin(winningNumber) {
    const winIdx = WHEEL_ORDER.indexOf(winningNumber);
    const slice = (Math.PI * 2) / WHEEL_ORDER.length;
    const startWheel = this.wheelAngle;
    // Opening drive + long graceful slow coast (~3.5 revolutions of the wheel)
    const wheelDelta = Math.PI * 6.5 + Math.random() * Math.PI * 1.5;

    // Wheel ease: brisk opening drive (0..0.25), then smooth exponential slow cut (0.25..1.0)
    const wheelEase = (p) => {
      if (p < 0.2) {
        // Accelerate smoothly from idle coast into brisk drive
        const t = p / 0.2;
        return 0.04 * t + 0.22 * (t * t);
      }
      const t = (p - 0.2) / 0.8;
      return 0.26 + 0.74 * (1 - Math.pow(1 - t, 2.6));
    };

    const wheelAtLock = startWheel + wheelDelta * wheelEase(0.76);
    const targetPocketAtLock = winIdx * slice + wheelAtLock;

    const startBall = this.ballAngle;
    const normStart = ((startBall % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const normTarget = ((targetPocketAtLock % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    let diff = normTarget - normStart;
    if (diff > 0) diff -= Math.PI * 2;
    const lockBallAngle = startBall + diff - Math.PI * 18; // ~9 brisk counter-clockwise revolutions

    this.spinAnim = {
      t0: performance.now(),
      duration: 8000,
      startWheel,
      wheelDelta,
      wheelEase,
      wheelAtLock,
      startBall,
      lockBallAngle,
      lastTick: 0,
    };
  }

  syncState(roomState) {
    const gs = roomState.gameState;
    if (!gs) return;
    if (gs.phase === 'spinning' && this.lastPhase !== 'spinning') {
      this.startSpin(gs.winningNumber);
    }
    this.lastPhase = gs.phase;

    if (gs.phase === 'result' && gs.winningNumber !== null) {
      const winPos = this.spotPositions.get(`straight:${gs.winningNumber}`);
      if (winPos) {
        this.dolly.visible = true;
        this.dolly.position.set(winPos.x, 0.792, winPos.z);
      }
    } else {
      this.dolly.visible = false;
    }

    const meCash = roomState.players?.[roomState.yourSeat]?.cash || '10000';
    const rackDenoms = computeDynamicChips(meCash);
    addChipsToMap(this.chipsGroup, this.spotPositions, gs.bets, roomState.yourSeat, rackDenoms, true);
  }

  update(t, dt = 0.016) {
    let ballY = 0.071;

    if (this.spinAnim) {
      const p = Math.min(1, (performance.now() - this.spinAnim.t0) / this.spinAnim.duration);
      const wEase = this.spinAnim.wheelEase(p);
      this.wheelAngle = this.spinAnim.startWheel + this.spinAnim.wheelDelta * wEase;

      if (p < 0.76) {
        // Ball racing and gradually slowing on track -> dropping across deflectors
        const bp = p / 0.76;
        const bEase = 1 - Math.pow(1 - bp, 2.3);
        this.ballAngle = this.spinAnim.startBall + (this.spinAnim.lockBallAngle - this.spinAnim.startBall) * bEase;

        if (bp < 0.45) {
          // Outer mahogany rim orbit
          this.ballRadius = 0.32;
          ballY = 0.094;
        } else if (bp < 0.84) {
          // Dropping off track & hitting diamond deflectors with realistic scatter hops
          const dp = (bp - 0.45) / 0.39;
          const deflectHop = Math.abs(Math.sin(dp * Math.PI * 5)) * (1 - dp) * 0.014;
          this.ballRadius = 0.32 - dp * 0.095 + deflectHop * 0.8;
          ballY = 0.094 - dp * 0.02 + deflectHop;
        } else {
          // Entering pocket with fret settle hop
          const fp = (bp - 0.84) / 0.16;
          const hop = Math.abs(Math.sin(fp * Math.PI * 2)) * (1 - fp) * 0.01;
          this.ballRadius = 0.225 - fp * 0.015;
          ballY = 0.074 - fp * 0.003 + hop;
        }

        const step = Math.floor(bEase * 44);
        if (step !== this.spinAnim.lastTick && bp < 0.94) {
          this.spinAnim.lastTick = step;
          audio.tick();
        }
      } else {
        // Ball caught inside winning pocket and rides WITH the slowly coasting rotor!
        const sp = (p - 0.76) / 0.24;
        const settleHop = sp < 0.35 ? Math.abs(Math.sin((sp / 0.35) * Math.PI)) * 0.006 : 0;
        this.ballRadius = 0.21;
        ballY = 0.071 + settleHop;
        this.ballAngle = this.spinAnim.lockBallAngle + (this.wheelAngle - this.spinAnim.wheelAtLock);
      }

      if (p >= 1) this.spinAnim = null;
    } else {
      // Gentle realistic casino wheel coast between spins (ball rides along if resting in pocket)
      const idleDelta = 0.24 * dt;
      this.wheelAngle += idleDelta;
      if (this.lastPhase === 'result') {
        this.ballAngle += idleDelta;
        this.ballRadius = 0.21;
        ballY = 0.071;
      } else {
        this.ballRadius = 0.32;
        ballY = 0.094;
      }
    }

    this.rotor.rotation.y = -this.wheelAngle;
    this.ball.position.set(
      Math.sin(this.ballAngle) * this.ballRadius,
      ballY,
      -Math.cos(this.ballAngle) * this.ballRadius
    );
  }
}

/* ==================== 3D BACCARAT TABLE ==================== */
export class BaccaratTable3D {
  constructor() {
    this.group = new THREE.Group();
    const base = createTableBase(2.15, 1.36, createBaccaratFeltTexture(), false);
    this.group.add(base);

    this.shoe = createCardShoe();
    this.shoe.position.set(-0.78, 0.784, -0.35);
    this.shoe.rotation.y = 0.4;
    this.group.add(this.shoe);

    const discard = createDiscardTray();
    discard.position.set(0.82, 0.784, -0.42);
    this.group.add(discard);

    const chipTray = createDealerChipRack();
    chipTray.position.set(-0.4, 0.784, -0.52);
    this.group.add(chipTray);

    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.2, metalness: 0.9 });

    this.interactables = [];
    this.spotPositions = new Map();

    const zones = [
      { key: 'player', xCenter: 325, label: 'PLAYER • Pays 1:1' },
      { key: 'tie', xCenter: 700, label: 'TIE • Pays 8:1' },
      { key: 'banker', xCenter: 1075, label: 'BANKER • Pays 0.95:1' },
    ];
    for (const z of zones) {
      const wx = (z.xCenter / 1400 - 0.5) * 2.15;
      const wz = (650 / 900 - 0.5) * 1.36;
      const bw = (330 / 1400) * 2.15;
      const bd = (210 / 900) * 1.36;
      this.spotPositions.set(z.key, new THREE.Vector3(wx, 0.788, wz + 0.05));

      // Raised 3D brass frame strips around each betting zone
      const frameBars = [
        [bw, 0.008, 0.008, wx, 0.786, wz - bd / 2],
        [bw, 0.008, 0.008, wx, 0.786, wz + bd / 2],
        [0.008, 0.008, bd, wx - bw / 2, 0.786, wz],
        [0.008, 0.008, bd, wx + bw / 2, 0.786, wz],
      ];
      for (const [fw, fh, fd, fx, fy, fz] of frameBars) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, fd), brassMat);
        b.position.set(fx, fy, fz);
        this.group.add(b);
      }

      const hoverMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(bw * 0.96, bd * 0.96),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.0, depthWrite: false })
      );
      hoverMesh.rotation.x = -Math.PI / 2;
      hoverMesh.position.set(wx, 0.787, wz);
      hoverMesh.userData = {
        actionType: 'baccarat_bet',
        zone: z.key,
        tooltip: z.label,
        hoverMesh,
      };
      this.group.add(hoverMesh);
      this.interactables.push(hoverMesh);
    }

    this.chipsGroup = new THREE.Group();
    this.cardsGroup = new THREE.Group();
    this.group.add(this.chipsGroup, this.cardsGroup);
    this.cardPool = [];
    this.shoeOrigin = new THREE.Vector3(-0.78, 0.85, -0.35);

    this.playerLabel = createNameplateSprite('PLAYER', '—', '#60a5fa');
    this.playerLabel.scale.set(0.42, 0.115, 1);
    this.playerLabel.position.set(-0.42, 1.07, -0.1);
    this.playerLabel.visible = false;
    this.group.add(this.playerLabel);

    this.bankerLabel = createNameplateSprite('BANKER', '—', '#f87171');
    this.bankerLabel.scale.set(0.42, 0.115, 1);
    this.bankerLabel.position.set(0.32, 1.07, -0.1);
    this.bankerLabel.visible = false;
    this.group.add(this.bankerLabel);
  }

  syncState(roomState) {
    const gs = roomState.gameState;
    if (!gs) return;

    const meCash = roomState.players?.[roomState.yourSeat]?.cash || '10000';
    const rackDenoms = computeDynamicChips(meCash);
    const betsFormatted = { 1: gs.bets[1] || {}, 2: gs.bets[2] || {} };
    addChipsToMap(this.chipsGroup, this.spotPositions, betsFormatted, roomState.yourSeat, rackDenoms, false);

    const desired = [];
    gs.playerCards.forEach((c, i) => {
      const isHidden = Boolean(c.hidden);
      desired.push({
        card: c,
        pos: new THREE.Vector3(-0.62 + i * 0.21, isHidden ? 0.798 + i * 0.002 : 0.875 + i * 0.003, 0.02),
        tiltX: 0.62,
      });
    });
    gs.bankerCards.forEach((c, i) => {
      const isHidden = Boolean(c.hidden);
      desired.push({
        card: c,
        pos: new THREE.Vector3(0.14 + i * 0.21, isHidden ? 0.798 + i * 0.002 : 0.875 + i * 0.003, 0.02),
        tiltX: 0.62,
      });
    });

    if (gs.playerCards.length > 0 || gs.bankerCards.length > 0) {
      this.playerLabel.visible = true;
      this.bankerLabel.visible = true;
      // Dynamically update floating score text
      const pTxt = gs.playerScore !== null ? `Score: ${gs.playerScore}` : 'Dealing...';
      const bTxt = gs.bankerScore !== null ? `Score: ${gs.bankerScore}` : 'Dealing...';
      this.updateLabel(this.playerLabel, 'PLAYER', pTxt, '#60a5fa');
      this.updateLabel(this.bankerLabel, 'BANKER', bTxt, '#f87171');
    } else {
      this.playerLabel.visible = false;
      this.bankerLabel.visible = false;
    }

    while (this.cardPool.length > desired.length) {
      const rem = this.cardPool.pop();
      this.cardsGroup.remove(rem.mesh);
    }
    desired.forEach((d, idx) => {
      let cardObj = this.cardPool[idx];
      if (!cardObj) {
        cardObj = new Card3D(d.card, this.shoeOrigin);
        this.cardsGroup.add(cardObj.mesh);
        this.cardPool.push(cardObj);
        audio.card();
      } else {
        cardObj.setCardFace(d.card);
      }
      cardObj.setTarget(d.pos, 0, Boolean(d.card.hidden), d.tiltX);
    });
  }

  updateLabel(sprite, title, sub, accent) {
    const { canvas, ctx, tex } = sprite.userData;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(7, 11, 16, 0.94)';
    ctx.beginPath();
    ctx.roundRect(16, 16, 736, 178, 36);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 56px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 384, 92);
    ctx.fillStyle = accent;
    ctx.font = '800 46px "JetBrains Mono", monospace';
    ctx.fillText(sub, 384, 156);
    tex.needsUpdate = true;
  }

  update(_t, dt = 0.016) {
    for (const c of this.cardPool) c.update(dt);
  }
}

/* ==================== 3D BLACKJACK TABLE ==================== */
export class BlackjackTable3D {
  constructor() {
    this.group = new THREE.Group();
    const base = createTableBase(2.15, 1.36, createBlackjackFeltTexture(), false);
    this.group.add(base);

    this.shoe = createCardShoe();
    this.shoe.position.set(-0.78, 0.784, -0.35);
    this.shoe.rotation.y = 0.4;
    this.group.add(this.shoe);

    const discard = createDiscardTray();
    discard.position.set(0.82, 0.784, -0.44);
    this.group.add(discard);

    const chipTray = createDealerChipRack();
    chipTray.position.set(0.0, 0.784, -0.56);
    this.group.add(chipTray);

    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.18, metalness: 0.92 });
    for (const [rx, rz] of [[0, 0.32], [0.51, -0.008]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.006, 10, 32), brassMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(rx, 0.786, rz);
      this.group.add(ring);
    }

    this.interactables = [];
    this.spotPositions = new Map();
    this.spotPositions.set('viewer', new THREE.Vector3(0, 0.788, 0.32));
    this.spotPositions.set('friend', new THREE.Vector3(0.51, 0.788, -0.008));

    const hitCircle = new THREE.Mesh(
      new THREE.CircleGeometry(0.12, 28),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.0, depthWrite: false })
    );
    hitCircle.rotation.x = -Math.PI / 2;
    hitCircle.position.set(0, 0.787, 0.32);
    hitCircle.userData = {
      actionType: 'blackjack_bet',
      tooltip: 'Click to place selected chip',
      hoverMesh: hitCircle,
    };
    this.group.add(hitCircle);
    this.interactables.push(hitCircle);

    this.chipsGroup = new THREE.Group();
    this.cardsGroup = new THREE.Group();
    this.group.add(this.chipsGroup, this.cardsGroup);
    this.cardPool = [];
    this.shoeOrigin = new THREE.Vector3(-0.78, 0.85, -0.35);

    this.dealerScoreSprite = createNameplateSprite('DEALER', '—', '#d4af37');
    this.dealerScoreSprite.scale.set(0.42, 0.115, 1);
    this.dealerScoreSprite.position.set(-0.02, 1.11, -0.34);
    this.dealerScoreSprite.visible = false;
    this.group.add(this.dealerScoreSprite);

    this.myScoreSprite = createNameplateSprite('YOU', '—', '#f5c542');
    this.myScoreSprite.scale.set(0.36, 0.1, 1);
    this.myScoreSprite.position.set(-0.38, 1.03, 0.04);
    this.myScoreSprite.visible = false;
    this.group.add(this.myScoreSprite);

    this.broScoreSprite = createNameplateSprite('FRIEND', '—', '#38bdf8');
    this.broScoreSprite.scale.set(0.36, 0.1, 1);
    this.broScoreSprite.position.set(0.56, 1.07, -0.08);
    this.broScoreSprite.visible = false;
    this.group.add(this.broScoreSprite);
  }

  syncState(roomState) {
    const gs = roomState.gameState;
    if (!gs) return;

    const yourSeat = roomState.yourSeat;
    const otherSeat = yourSeat === 1 ? 2 : 1;

    const chipsMap = { 1: {}, 2: {} };
    const getSeatBet = (s) => {
      if (gs.phase === 'betting') return gs.bets[s] || '0';
      return (gs.hands[s] || []).reduce((acc, h) => acc + BigInt(h.bet), 0n).toString();
    };
    chipsMap[yourSeat].viewer = getSeatBet(yourSeat);
    chipsMap[otherSeat].friend = getSeatBet(otherSeat);
    const meCash = roomState.players?.[yourSeat]?.cash || '10000';
    const rackDenoms = computeDynamicChips(meCash);
    addChipsToMap(this.chipsGroup, this.spotPositions, chipsMap, yourSeat, rackDenoms, false);

    const desired = [];
    (gs.dealerCards || []).forEach((c, i) => {
      const isHidden = Boolean(c.hidden);
      desired.push({
        card: c,
        // Slightly higher & right of player's left-shifted hand so NEVER occluded!
        pos: new THREE.Vector3(-0.18 + i * 0.21, isHidden ? 0.8 + i * 0.002 : 0.925 + i * 0.004, -0.26),
        rotY: 0,
        tiltX: 0.56,
      });
    });

    const myHands = gs.hands?.[yourSeat] || [];
    myHands.forEach((h, hIdx) => {
      const baseX = myHands.length > 1 ? (hIdx === 0 ? -0.6 : -0.18) : -0.46;
      h.cards.forEach((c, i) => {
        desired.push({
          card: c,
          // Positioned above bottom HUD bar & left of Dealer's hand so 100% unobstructed!
          pos: new THREE.Vector3(baseX + i * 0.195, 0.865 + i * 0.004, 0.12),
          rotY: 0,
          tiltX: 0.62,
        });
      });
    });

    const broHands = gs.hands?.[otherSeat] || [];
    broHands.forEach((h, hIdx) => {
      const offset = broHands.length > 1 ? (hIdx === 0 ? -0.18 : 0.18) : 0;
      h.cards.forEach((c, i) => {
        desired.push({
          card: c,
          pos: new THREE.Vector3(0.42 + offset + i * 0.15, 0.88 + i * 0.005, -0.02 + i * 0.03),
          rotY: -0.35,
          tiltX: 0.58,
        });
      });
    });

    // Update 3D floating hand score sprites directly over cards
    if (gs.dealerCards?.length > 0 && gs.dealerEval) {
      this.dealerScoreSprite.visible = true;
      const dSub = gs.dealerHoleHidden
        ? `${gs.dealerEval.total} + ?`
        : gs.dealerEval.isBust
          ? `BUST (${gs.dealerEval.total})`
          : gs.dealerEval.isBlackjack
            ? 'BLACKJACK!'
            : `Total: ${gs.dealerEval.total}`;
      this.updateLabel(this.dealerScoreSprite, 'ARTHUR (DEALER)', dSub, '#d4af37');
    } else {
      this.dealerScoreSprite.visible = false;
    }

    if (myHands.length > 0) {
      this.myScoreSprite.visible = true;
      const mSub = myHands
        .map((h) => (h.result ? `${h.result.toUpperCase()} (${h.eval.total})` : `Total: ${h.eval.total}`))
        .join(' | ');
      this.updateLabel(this.myScoreSprite, 'YOUR HAND', mSub, '#f5c542');
    } else {
      this.myScoreSprite.visible = false;
    }

    if (broHands.length > 0) {
      this.broScoreSprite.visible = true;
      const broName = roomState.players[otherSeat]?.name || 'FRIEND';
      const bSub = broHands
        .map((h) => (h.result ? `${h.result.toUpperCase()} (${h.eval.total})` : `Total: ${h.eval.total}`))
        .join(' | ');
      this.updateLabel(this.broScoreSprite, broName.toUpperCase(), bSub, '#38bdf8');
    } else {
      this.broScoreSprite.visible = false;
    }

    while (this.cardPool.length > desired.length) {
      const rem = this.cardPool.pop();
      this.cardsGroup.remove(rem.mesh);
    }
    desired.forEach((d, idx) => {
      let cardObj = this.cardPool[idx];
      if (!cardObj) {
        cardObj = new Card3D(d.card, this.shoeOrigin);
        this.cardsGroup.add(cardObj.mesh);
        this.cardPool.push(cardObj);
        audio.card();
      } else {
        cardObj.setCardFace(d.card);
      }
      cardObj.setTarget(d.pos, d.rotY, Boolean(d.card.hidden), d.tiltX);
    });
  }

  updateLabel(sprite, title, sub, accent) {
    const { canvas, ctx, tex } = sprite.userData;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(7, 11, 16, 0.94)';
    ctx.beginPath();
    ctx.roundRect(16, 16, 736, 178, 36);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 52px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 384, 90);
    ctx.fillStyle = accent;
    ctx.font = '800 46px "JetBrains Mono", monospace';
    ctx.fillText(sub, 384, 156);
    tex.needsUpdate = true;
  }

  update(_t, dt = 0.016) {
    for (const c of this.cardPool) c.update(dt);
  }
}
