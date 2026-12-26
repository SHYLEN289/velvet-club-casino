import * as THREE from 'three';
import { createNameplateSprite, updateNameplateSprite, createLeatherBumpTexture } from './textures.js';

let sharedLeatherBump = null;
function getLeatherBump() {
  if (!sharedLeatherBump) sharedLeatherBump = createLeatherBumpTexture();
  return sharedLeatherBump;
}

function createArmchair(seatAccentHex) {
  const chair = new THREE.Group();
  const leatherMat = new THREE.MeshPhysicalMaterial({
    color: 0x181a22,
    roughness: 0.42,
    metalness: 0.08,
    clearcoat: 0.35,
    clearcoatRoughness: 0.45,
    bumpMap: getLeatherBump(),
    bumpScale: 0.004,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: seatAccentHex,
    roughness: 0.22,
    metalness: 0.85,
  });

  // Heavy brass swivel pedestal
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.29, 0.045, 24), trimMat);
  base.position.y = 0.0225;
  chair.add(base);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.06, 0.42, 16), trimMat);
  stem.position.y = 0.24;
  chair.add(stem);

  // Plush rounded seat cushion
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.13, 0.52), leatherMat);
  cushion.position.y = 0.48;
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  chair.add(cushion);

  // Curved tufted backrest
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.64, 0.11), leatherMat);
  back.position.set(0, 0.83, -0.22);
  back.rotation.x = -0.09;
  back.castShadow = true;
  chair.add(back);

  // Top brass crest bar & side bolsters
  const crest = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.54, 12), trimMat);
  crest.rotation.z = Math.PI / 2;
  crest.position.set(0, 1.14, -0.25);
  chair.add(crest);

  for (const sx of [-0.275, 0.275]) {
    const bolster = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.58, 12), leatherMat);
    bolster.position.set(sx, 0.82, -0.2);
    bolster.rotation.x = -0.09;
    chair.add(bolster);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.48), leatherMat);
    arm.position.set(sx, 0.68, -0.02);
    arm.castShadow = true;
    chair.add(arm);
  }

  return chair;
}

function createDetailedHand(skinMat, cuffMat, goldMat, hasWatch = false) {
  const hand = new THREE.Group();
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.038, 14), cuffMat);
  cuff.position.y = 0.02;
  hand.add(cuff);

  const cufflink = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), goldMat);
  cufflink.position.set(0.044, 0.02, 0);
  hand.add(cufflink);

  if (hasWatch) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.043, 0.043, 0.022, 14),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4, metalness: 0.5 })
    );
    band.position.y = 0.045;
    hand.add(band);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.008, 14), goldMat);
    dial.rotation.z = Math.PI / 2;
    dial.position.set(0.042, 0.045, 0.01);
    hand.add(dial);
  }

  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.075, 0.032), skinMat);
  palm.position.y = -0.035;
  palm.castShadow = true;
  hand.add(palm);

  // 4 fingers + thumb
  for (let f = 0; f < 4; f++) {
    const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0065, 0.055, 8), skinMat);
    finger.position.set(-0.024 + f * 0.016, -0.092, 0.006);
    finger.rotation.x = 0.25;
    hand.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0075, 0.045, 8), skinMat);
  thumb.position.set(0.038, -0.055, 0.018);
  thumb.rotation.z = -0.5;
  thumb.rotation.x = 0.35;
  hand.add(thumb);

  return hand;
}

export function createHumanFigure({
  isDealer = false,
  suitColor = 0x141821,
  shirtColor = 0xf8fafc,
  tieColor = 0xd4af37,
  skinColor = 0xe4b089,
  hairColor = 0x241c18,
  irisColor = 0x3b2f2f,
  accentHex = 0xd4af37,
  seated = true,
  hasWatch = false,
}) {
  const root = new THREE.Group();

  const suitMat = new THREE.MeshPhysicalMaterial({
    color: suitColor,
    roughness: 0.62,
    metalness: 0.06,
    sheen: 0.35,
    sheenColor: new THREE.Color(0x334155),
  });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0x1e2028, roughness: 0.55 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.45 });
  const tieMat = new THREE.MeshPhysicalMaterial({
    color: tieColor,
    roughness: 0.28,
    metalness: 0.35,
    clearcoat: 0.4,
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.2, metalness: 0.9 });
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: skinColor,
    roughness: 0.52,
    metalness: 0.0,
    clearcoat: 0.08,
    clearcoatRoughness: 0.7,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.78 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x090c12, roughness: 0.2 });
  const irisMat = new THREE.MeshStandardMaterial({ color: irisColor, roughness: 0.2 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0xb97a68, roughness: 0.55 });

  if (seated) {
    root.add(createArmchair(accentHex));
  }

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = seated ? 0.54 : 0.92;
  root.add(bodyGroup);

  // Legs
  for (const lx of [-0.11, 0.11]) {
    if (seated) {
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.068, 0.44, 14), suitMat);
      thigh.rotation.x = Math.PI / 2;
      thigh.position.set(lx, 0.02, 0.18);
      bodyGroup.add(thigh);

      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.054, 0.46, 14), suitMat);
      shin.position.set(lx, -0.22, 0.36);
      bodyGroup.add(shin);
    } else {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.058, 0.92, 14), suitMat);
      leg.position.set(lx, -0.46, 0);
      leg.castShadow = true;
      bodyGroup.add(leg);
    }
  }

  // Sculpted Torso + Tailored Jacket
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.17, 0.54, 20), suitMat);
  torso.scale.set(1.18, 1, 0.72);
  torso.position.y = 0.28;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Shoulder pads for athletic tailored silhouette
  for (const sx of [-0.21, 0.21]) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 14), suitMat);
    pad.scale.set(1.1, 0.78, 0.92);
    pad.position.set(sx, 0.51, 0);
    bodyGroup.add(pad);
  }

  // Crisp V-front shirt + optional waistcoat
  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.37, 0.045), shirtMat);
  shirt.position.set(0, 0.34, 0.13);
  bodyGroup.add(shirt);

  if (isDealer) {
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.24, 0.03), vestMat);
    vest.position.set(0, 0.25, 0.142);
    bodyGroup.add(vest);
  }

  // Suit V-lapels
  for (const lx of [-1, 1]) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.31, 0.025), suitMat);
    lapel.position.set(lx * 0.072, 0.38, 0.148);
    lapel.rotation.z = lx * 0.22;
    bodyGroup.add(lapel);
  }

  // Pocket square
  const pocketSq = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.03, 0.01), tieMat);
  pocketSq.position.set(0.13, 0.39, 0.142);
  pocketSq.rotation.z = -0.15;
  bodyGroup.add(pocketSq);

  // Silk Tie / Sculpted Bow Tie
  if (isDealer) {
    const bowCenter = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.022, 0.024), tieMat);
    bowCenter.position.set(0, 0.51, 0.158);
    bodyGroup.add(bowCenter);
    const bowLeft = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.055, 4), tieMat);
    bowLeft.rotation.z = -Math.PI / 2;
    bowLeft.position.set(-0.032, 0.51, 0.158);
    bodyGroup.add(bowLeft);
    const bowRight = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.055, 4), tieMat);
    bowRight.rotation.z = Math.PI / 2;
    bowRight.position.set(0.032, 0.51, 0.158);
    bodyGroup.add(bowRight);
  } else {
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.035, 6), tieMat);
    knot.rotation.x = Math.PI;
    knot.position.set(0, 0.5, 0.158);
    bodyGroup.add(knot);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.25, 0.018), tieMat);
    tie.position.set(0, 0.36, 0.156);
    bodyGroup.add(tie);
  }

  // Neck + Sculpted Head Group
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.13, 14), skinMat);
  neck.position.y = 0.585;
  bodyGroup.add(neck);

  // Shirt collar wings
  for (const cx of [-1, 1]) {
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.03), shirtMat);
    collar.position.set(cx * 0.045, 0.545, 0.125);
    collar.rotation.y = cx * -0.4;
    bodyGroup.add(collar);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.725, 0.01);
  bodyGroup.add(headGroup);

  // Cranium + Contoured Jaw/Chin
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.138, 28, 24), skinMat);
  cranium.scale.set(0.92, 1.05, 0.98);
  cranium.position.y = 0.02;
  cranium.castShadow = true;
  headGroup.add(cranium);

  const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.058, 0.11, 18), skinMat);
  jaw.scale.set(0.98, 1, 0.88);
  jaw.position.set(0, -0.065, 0.022);
  jaw.castShadow = true;
  headGroup.add(jaw);

  // Sculpted Ears
  for (const ex of [-0.125, 0.125]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 12), skinMat);
    ear.scale.set(0.45, 1.15, 0.7);
    ear.position.set(ex, 0.005, -0.01);
    headGroup.add(ear);
  }

  // Layered Styled Hair
  const hairCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.144, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.55),
    hairMat
  );
  hairCrown.scale.set(0.94, 1.04, 1.0);
  hairCrown.position.set(0, 0.032, -0.015);
  hairCrown.rotation.x = -0.22;
  headGroup.add(hairCrown);

  const hairFront = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.048, 0.09), hairMat);
  hairFront.position.set(0, 0.125, 0.055);
  hairFront.rotation.x = 0.28;
  hairFront.rotation.z = isDealer ? -0.06 : 0.08;
  headGroup.add(hairFront);

  // Detailed Eyes (Sclera + Iris + Pupil + Catchlight + Blinking Eyelids)
  const eyelids = [];
  for (const ex of [-0.045, 0.045]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.02, 14, 14), shirtMat);
    sclera.scale.set(1.05, 0.82, 0.7);
    sclera.position.set(ex, 0.018, 0.118);
    headGroup.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 12), irisMat);
    iris.position.set(ex, 0.018, 0.129);
    headGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.007, 10, 10), darkMat);
    pupil.position.set(ex, 0.018, 0.135);
    headGroup.add(pupil);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.028, 0.024), skinMat);
    lid.position.set(ex, 0.034, 0.128);
    lid.scale.y = 0.1;
    headGroup.add(lid);
    eyelids.push(lid);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.011, 0.018), hairMat);
    brow.position.set(ex, 0.05, 0.126);
    brow.rotation.z = ex < 0 ? 0.06 : -0.06;
    headGroup.add(brow);
  }

  // Monocle on Arthur
  if (isDealer) {
    const monocle = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.004, 10, 24), goldMat);
    monocle.position.set(0.045, 0.018, 0.136);
    headGroup.add(monocle);
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.03, 20),
      new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.18, roughness: 0.05, clearcoat: 1 })
    );
    lens.position.set(0.045, 0.018, 0.136);
    headGroup.add(lens);
  }

  // Sculpted Nose Bridge
  const noseBridge = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.048, 0.028), skinMat);
  noseBridge.position.set(0, 0.002, 0.132);
  noseBridge.rotation.x = -0.22;
  headGroup.add(noseBridge);

  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 12), skinMat);
  noseTip.position.set(0, -0.022, 0.144);
  headGroup.add(noseTip);

  // Expressive Lips + Animated Speaking Mouth
  const upperLip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.011, 0.015), lipMat);
  upperLip.position.set(0, -0.058, 0.128);
  headGroup.add(upperLip);

  const lowerJawMouth = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.013, 0.016), lipMat);
  lowerJawMouth.position.set(0, -0.072, 0.125);
  headGroup.add(lowerJawMouth);

  // Subtle trimmed mustache on Arthur for classic Monte Carlo croupier charm
  if (isDealer) {
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.012, 0.016), hairMat);
    stache.position.set(0, -0.044, 0.134);
    headGroup.add(stache);
  }

  // Articulated Arms with Cuffs & Detailed Hands
  const makeArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.255, 0.49, 0);
    bodyGroup.add(shoulder);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.05, 0.28, 14), suitMat);
    upper.position.y = -0.13;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.27, 0);
    shoulder.add(elbow);

    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.041, 0.25, 14), suitMat);
    fore.position.y = -0.12;
    fore.castShadow = true;
    elbow.add(fore);

    const hand = createDetailedHand(skinMat, shirtMat, goldMat, hasWatch && side === -1);
    hand.position.y = -0.255;
    elbow.add(hand);

    shoulder.rotation.x = -0.58;
    shoulder.rotation.z = side * 0.09;
    elbow.rotation.x = -0.78;

    return { shoulder, elbow };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  return {
    root,
    bodyGroup,
    headGroup,
    eyelids,
    lowerJawMouth,
    leftArm,
    rightArm,
    nextBlink: 1.5 + Math.random() * 3,
    blinkTimer: 0,
  };
}

export class CasinoCast {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);

    this.arthur = createHumanFigure({
      isDealer: true,
      suitColor: 0x0e1118,
      tieColor: 0xd4af37,
      hairColor: 0x3f4756,
      skinColor: 0xe6b692,
      irisColor: 0x3b82f6,
      seated: false,
    });
    this.arthur.root.position.set(-0.62, 0, -1.25);
    this.arthur.root.rotation.y = 0.25;
    this.group.add(this.arthur.root);

    this.arthurPlate = createNameplateSprite('ARTHUR', 'CROUPIER', '#d4af37');
    this.arthurPlate.position.set(0, 2.04, 0);
    this.arthur.root.add(this.arthurPlate);

    this.bro = createHumanFigure({
      isDealer: false,
      suitColor: 0x162436,
      tieColor: 0x38bdf8,
      hairColor: 0x1a1412,
      skinColor: 0xdfa77f,
      irisColor: 0x4b3621,
      accentHex: 0x38bdf8,
      seated: true,
      hasWatch: true,
    });
    this.bro.root.position.set(0.52, 0, -1.18);
    this.bro.root.rotation.y = -0.22;
    this.bro.root.visible = false;
    this.group.add(this.bro.root);

    this.broPlate = createNameplateSprite('Waiting for Friend...', '', '#38bdf8');
    this.broPlate.position.set(0, 1.64, 0);
    this.bro.root.add(this.broPlate);

    this.myChair = createArmchair(0xf5c542);
    this.myChair.position.set(0, 0, 1.32);
    this.myChair.rotation.y = Math.PI;
    this.group.add(this.myChair);

    this.broTargetYaw = 0;
    this.broTargetPitch = 0;
    this.broVoiceLevel = 0;
    this.arthurActionTimer = 0;
    this.broReactTimer = 0;
    this.broReactType = null;
  }

  setStationLayout(mode) {
    if (mode === 'lobby') {
      this.arthur.root.position.set(-0.55, 0, -1.25);
      this.arthur.root.rotation.y = 0.25;
      this.bro.root.position.set(0.55, 0, -1.18);
      this.bro.root.rotation.y = -0.25;
    } else if (mode === 'roulette') {
      this.arthur.root.position.set(-0.92, 0, -1.18);
      this.arthur.root.rotation.y = 0.45;
      this.bro.root.position.set(0.55, 0, -1.15);
      this.bro.root.rotation.y = -0.22;
    } else if (mode === 'baccarat') {
      this.arthur.root.position.set(-0.55, 0, -1.25);
      this.arthur.root.rotation.y = 0.2;
      this.bro.root.position.set(0.55, 0, -1.18);
      this.bro.root.rotation.y = -0.22;
    } else if (mode === 'blackjack') {
      this.arthur.root.position.set(0.0, 0, -1.32);
      this.arthur.root.rotation.y = 0.0;
      this.bro.root.position.set(1.08, 0, -0.58);
      this.bro.root.rotation.y = -0.82;
    }
  }

  updatePlayers(roomState) {
    const yourSeat = roomState.yourSeat;
    const otherSeat = yourSeat === 1 ? 2 : 1;
    const broPlayer = roomState.players[otherSeat];

    if (broPlayer) {
      this.bro.root.visible = true;
      const accent = otherSeat === 1 ? '#f5c542' : '#38bdf8';
      const cashLabel =
        broPlayer.cash === '0'
          ? '$0 (BUSTED)'
          : `$${
              broPlayer.cash.length > 9
                ? broPlayer.cash.slice(0, 4) + '..'
                : Number(broPlayer.cash).toLocaleString()
            }`;
      updateNameplateSprite(
        this.broPlate,
        `${broPlayer.name}${broPlayer.connected ? '' : ' (Away)'}`,
        cashLabel,
        accent
      );
    } else {
      this.bro.root.visible = false;
    }
  }

  setBroLook(yaw, pitch) {
    this.broTargetYaw = THREE.MathUtils.clamp(yaw, -1.1, 1.1);
    this.broTargetPitch = THREE.MathUtils.clamp(pitch, -0.5, 0.5);
  }

  setBroVoiceLevel(level) {
    this.broVoiceLevel = level;
  }

  triggerArthurGesture() {
    this.arthurActionTimer = 1.6;
  }

  triggerBroReaction(type) {
    this.broReactType = type;
    this.broReactTimer = 1.8;
  }

  updateBlink(fig, dt) {
    fig.nextBlink -= dt;
    if (fig.nextBlink <= 0) {
      fig.blinkTimer = 0.14;
      fig.nextBlink = 2.5 + Math.random() * 4;
    }
    let scaleY = 0.08;
    if (fig.blinkTimer > 0) {
      fig.blinkTimer = Math.max(0, fig.blinkTimer - dt);
      scaleY = 1.0;
    }
    for (const lid of fig.eyelids) {
      lid.scale.y = THREE.MathUtils.lerp(lid.scale.y, scaleY, Math.min(1, dt * 28));
    }
  }

  update(t, dt) {
    this.updateBlink(this.arthur, dt);
    if (this.bro.root.visible) this.updateBlink(this.bro, dt);

    // Arthur breathing, gesture & speaking lip movement
    this.arthur.bodyGroup.position.y = 0.92 + Math.sin(t * 1.8) * 0.007;
    if (this.arthurActionTimer > 0) {
      this.arthurActionTimer = Math.max(0, this.arthurActionTimer - dt);
      const wave = Math.sin(this.arthurActionTimer * 6) * 0.34;
      this.arthur.rightArm.shoulder.rotation.x = -0.88 + wave;
      this.arthur.leftArm.shoulder.rotation.x = -0.78 - wave * 0.5;
      this.arthur.headGroup.rotation.x = 0.07 * Math.sin(t * 5);
      this.arthur.lowerJawMouth.position.y = -0.072 - Math.abs(Math.sin(t * 16)) * 0.014;
    } else {
      this.arthur.rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(this.arthur.rightArm.shoulder.rotation.x, -0.58, dt * 4);
      this.arthur.leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(this.arthur.leftArm.shoulder.rotation.x, -0.58, dt * 4);
      this.arthur.headGroup.rotation.y = Math.sin(t * 0.7) * 0.12;
      this.arthur.headGroup.rotation.x = THREE.MathUtils.lerp(this.arthur.headGroup.rotation.x, 0.05, dt * 4);
      this.arthur.lowerJawMouth.position.y = THREE.MathUtils.lerp(this.arthur.lowerJawMouth.position.y, -0.072, dt * 10);
    }

    // Bro breathing, look-sync, live voice lip-sync & win/lose reactions
    if (this.bro.root.visible) {
      this.bro.bodyGroup.position.y = 0.54 + Math.sin(t * 2.1 + 1.0) * 0.006;
      this.bro.headGroup.rotation.y = THREE.MathUtils.lerp(this.bro.headGroup.rotation.y, -this.broTargetYaw, dt * 7);
      this.bro.headGroup.rotation.x = THREE.MathUtils.lerp(
        this.bro.headGroup.rotation.x,
        -this.broTargetPitch + this.broVoiceLevel * 0.05 * Math.sin(t * 10),
        dt * 7
      );

      const mouthOpen = this.broVoiceLevel > 0.04 ? Math.min(0.02, this.broVoiceLevel * 0.032 * (0.6 + 0.4 * Math.sin(t * 24))) : 0;
      this.bro.lowerJawMouth.position.y = THREE.MathUtils.lerp(this.bro.lowerJawMouth.position.y, -0.072 - mouthOpen, dt * 18);

      if (this.broReactTimer > 0) {
        this.broReactTimer = Math.max(0, this.broReactTimer - dt);
        if (this.broReactType === 'win') {
          this.bro.rightArm.shoulder.rotation.x = -1.55 + Math.sin(t * 10) * 0.25;
          this.bro.leftArm.shoulder.rotation.x = -1.45 + Math.cos(t * 10) * 0.25;
        } else {
          this.bro.headGroup.rotation.x = 0.32;
          this.bro.headGroup.rotation.y = Math.sin(t * 12) * 0.2;
        }
      } else {
        this.bro.rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(this.bro.rightArm.shoulder.rotation.x, -0.58, dt * 4);
        this.bro.leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(this.bro.leftArm.shoulder.rotation.x, -0.58, dt * 4);
      }
    }
  }
}
