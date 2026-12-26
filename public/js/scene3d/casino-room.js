import * as THREE from 'three';
import {
  createCarpetTexture,
  createMahoganyTexture,
  createMarbleTexture,
  createArtworkTexture,
} from './textures.js';

function createCasinoReflectionEnv(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x120d10);

  // Warm overhead chandelier bounce + amber wall sconces + cool casino highlights
  const lights = [
    { color: 0xffe4b5, pos: [0, 5, 0], scale: [4, 0.4, 4] },
    { color: 0xf59e0b, pos: [6, 2.5, -7], scale: [3, 2, 0.4] },
    { color: 0x38bdf8, pos: [-7, 2.5, 0], scale: [0.4, 2, 5] },
    { color: 0x10b981, pos: [0, -2, 0], scale: [5, 0.3, 5] },
    { color: 0xffd27d, pos: [-5, 3, 5], scale: [2, 2, 0.4] },
    { color: 0xffd27d, pos: [5, 3, 5], scale: [2, 2, 0.4] },
  ];
  for (const l of lights) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(...l.scale),
      new THREE.MeshBasicMaterial({ color: l.color })
    );
    m.position.set(...l.pos);
    envScene.add(m);
  }

  const target = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return target.texture;
}

export function buildCasinoEnvironment(scene, renderer) {
  if (renderer) {
    scene.environment = createCasinoReflectionEnv(renderer);
    scene.environmentIntensity = 0.42;
  }

  const group = new THREE.Group();
  const animatables = [];

  const carpetTex = createCarpetTexture();
  const mahoganyTex = createMahoganyTexture();
  const marbleTex = createMarbleTexture();

  const carpetMat = new THREE.MeshStandardMaterial({
    map: carpetTex,
    roughness: 0.92,
    metalness: 0.02,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x1a0b10,
    roughness: 0.85,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: mahoganyTex,
    roughness: 0.28,
    metalness: 0.14,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.18,
    metalness: 0.92,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    map: marbleTex,
    roughness: 0.18,
    metalness: 0.18,
  });
  const velvetRopeMat = new THREE.MeshPhysicalMaterial({
    color: 0x7f1d1d,
    roughness: 0.75,
    sheen: 0.85,
    sheenColor: new THREE.Color(0xdc2626),
  });

  // Floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), carpetMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Coffered Ceiling
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshStandardMaterial({ color: 0x0e0a0c, roughness: 0.85 })
  );
  ceiling.position.y = 6.2;
  ceiling.rotation.x = Math.PI / 2;
  group.add(ceiling);

  for (let i = -8; i <= 8; i += 4) {
    const beamX = new THREE.Mesh(new THREE.BoxGeometry(24, 0.24, 0.36), woodMat);
    beamX.position.set(0, 6.08, i);
    group.add(beamX);

    const beamZ = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 24), woodMat);
    beamZ.position.set(i, 6.08, 0);
    group.add(beamZ);
  }

  // Four enclosing walls + mahogany wainscoting
  const wallPositions = [
    { pos: [0, 3.1, -11.5], rotY: 0 },
    { pos: [0, 3.1, 11.5], rotY: Math.PI },
    { pos: [-11.5, 3.1, 0], rotY: Math.PI / 2 },
    { pos: [11.5, 3.1, 0], rotY: -Math.PI / 2 },
  ];

  for (const w of wallPositions) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(23.2, 6.2, 0.3), wallMat);
    wall.position.set(...w.pos);
    wall.rotation.y = w.rotY;
    wall.receiveShadow = true;
    group.add(wall);

    const wainscot = new THREE.Mesh(new THREE.BoxGeometry(23.0, 1.38, 0.36), woodMat);
    wainscot.position.set(w.pos[0], 0.69, w.pos[2]);
    wainscot.rotation.y = w.rotY;
    group.add(wainscot);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(23.0, 0.08, 0.42), goldMat);
    trim.position.set(w.pos[0], 1.39, w.pos[2]);
    trim.rotation.y = w.rotY;
    group.add(trim);
  }

  // Gilded Framed Wall Paintings (Back & Right Walls)
  const paintings = [
    { pos: [-4.2, 3.2, -11.28], rotY: 0, v: 0 },
    { pos: [0.0, 3.2, -11.28], rotY: 0, v: 1 },
    { pos: [11.28, 3.2, -2.5], rotY: -Math.PI / 2, v: 2 },
    { pos: [11.28, 3.2, 2.5], rotY: -Math.PI / 2, v: 0 },
  ];
  for (const p of paintings) {
    const frameGroup = new THREE.Group();
    frameGroup.position.set(...p.pos);
    frameGroup.rotation.y = p.rotY;

    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.65, 0.09), goldMat);
    frameGroup.add(frame);

    const canvas = new THREE.Mesh(
      new THREE.PlaneGeometry(2.08, 1.44),
      new THREE.MeshStandardMaterial({ map: createArtworkTexture(p.v), roughness: 0.4 })
    );
    canvas.position.z = 0.05;
    frameGroup.add(canvas);

    // Picture gallery sconce bar above frame
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.14), goldMat);
    lamp.position.set(0, 0.92, 0.12);
    frameGroup.add(lamp);

    group.add(frameGroup);
  }

  // 6 Grand Marble Columns around the VIP Pit
  const columnCoords = [
    [-4.8, -4.6],
    [4.8, -4.6],
    [-5.4, 0.4],
    [5.4, 0.4],
    [-4.8, 4.8],
    [4.8, 4.8],
  ];
  for (const [cx, cz] of columnCoords) {
    const col = new THREE.Group();
    col.position.set(cx, 0, cz);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.46, 0.98), marbleMat);
    base.position.y = 0.23;
    base.castShadow = true;
    col.add(base);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.39, 5.2, 24), marbleMat);
    shaft.position.y = 3.05;
    shaft.castShadow = true;
    col.add(shaft);

    const goldRing = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.045, 12, 28), goldMat);
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.y = 5.55;
    col.add(goldRing);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.36, 0.95), woodMat);
    cap.position.y = 5.85;
    col.add(cap);

    // Warm brass wall sconce with glowing glass bulb
    const sconceX = cx > 0 ? -0.41 : 0.41;
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.12), goldMat);
    bracket.position.set(sconceX, 2.65, 0);
    col.add(bracket);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xffdca0 })
    );
    bulb.position.set(sconceX + (cx > 0 ? -0.06 : 0.06), 2.75, 0);
    col.add(bulb);

    group.add(col);
  }

  // Grand Crystal Chandelier above table + subtle volumetric light cone
  const chand = new THREE.Group();
  chand.position.set(0, 5.25, 0);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.35, 12), goldMat);
  rod.position.y = 0.5;
  chand.add(rod);

  const rings = [
    { r: 1.35, y: -0.1, bulbs: 14 },
    { r: 0.88, y: -0.45, bulbs: 9 },
    { r: 0.44, y: -0.78, bulbs: 6 },
  ];
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    emissive: 0xffd27d,
    emissiveIntensity: 0.95,
    roughness: 0.05,
    metalness: 0.1,
    clearcoat: 1.0,
  });
  for (const ring of rings) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(ring.r, 0.036, 12, 40), goldMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = ring.y;
    chand.add(hoop);

    for (let i = 0; i < ring.bulbs; i++) {
      const a = (i / ring.bulbs) * Math.PI * 2;
      const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), crystalMat);
      prism.position.set(Math.cos(a) * ring.r, ring.y - 0.13, Math.sin(a) * ring.r);
      chand.add(prism);
    }
  }
  group.add(chand);
  animatables.push((t) => {
    chand.rotation.y = t * 0.06;
  });

  // Subtle atmospheric spotlight beam cone onto the table
  const coneGeo = new THREE.CylinderGeometry(0.45, 2.25, 4.1, 32, 1, true);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffe4b5,
    transparent: true,
    opacity: 0.035,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lightCone = new THREE.Mesh(coneGeo, coneMat);
  lightCone.position.set(0, 2.85, 0);
  group.add(lightCone);

  // Glowing Slot Machine Bank along left wall
  const slotPalette = [0xf43f5e, 0x38bdf8, 0xf59e0b, 0xa855f7, 0x22c55e];
  for (let i = 0; i < 5; i++) {
    const slot = new THREE.Group();
    slot.position.set(-9.6, 0, -5.0 + i * 2.4);
    slot.rotation.y = Math.PI / 2;

    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 2.15, 0.85),
      new THREE.MeshStandardMaterial({ color: 0x1a1f29, roughness: 0.3, metalness: 0.65 })
    );
    cab.position.y = 1.075;
    cab.castShadow = true;
    slot.add(cab);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.9), goldMat);
    trim.position.y = 2.15;
    slot.add(trim);

    const screenMat = new THREE.MeshBasicMaterial({ color: slotPalette[i % slotPalette.length] });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.62), screenMat);
    screen.position.set(0, 1.38, 0.435);
    slot.add(screen);

    const topper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.36, 0.28, 16),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    topper.position.set(0, 2.32, 0);
    slot.add(topper);

    group.add(slot);
    animatables.push((t) => {
      const pulse = 0.68 + 0.32 * Math.sin(t * 2.2 + i * 1.4);
      screenMat.color.setHex(slotPalette[i % slotPalette.length]).multiplyScalar(pulse);
    });
  }

  // Luxury Cocktail Bar along back-right wall
  const barGroup = new THREE.Group();
  barGroup.position.set(5.5, 0, -9.6);
  const barCounter = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.12, 1.05), woodMat);
  barCounter.position.y = 0.56;
  barCounter.castShadow = true;
  barGroup.add(barCounter);

  const barTop = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.08, 1.25), marbleMat);
  barTop.position.y = 1.14;
  barGroup.add(barTop);

  const shelfBack = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 2.4, 0.22),
    new THREE.MeshStandardMaterial({
      color: 0x3b1a0e,
      emissive: 0x92400e,
      emissiveIntensity: 0.55,
    })
  );
  shelfBack.position.set(0, 2.1, -1.3);
  barGroup.add(shelfBack);

  for (let b = -2.0; b <= 2.0; b += 0.45) {
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.06, 0.36, 12),
      new THREE.MeshPhysicalMaterial({
        color: b % 0.9 === 0 ? 0xf59e0b : 0x10b981,
        emissive: 0xd97706,
        emissiveIntensity: 0.22,
        roughness: 0.08,
        clearcoat: 1.0,
      })
    );
    bottle.position.set(b, 1.72, -1.12);
    barGroup.add(bottle);
  }
  for (let s = -2.0; s <= 2.0; s += 1.0) {
    const stoolStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 12), goldMat);
    stoolStem.position.set(s, 0.36, 0.95);
    barGroup.add(stoolStem);
    const stoolSeat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.09, 18),
      new THREE.MeshPhysicalMaterial({ color: 0x6b1420, roughness: 0.45, clearcoat: 0.3 })
    );
    stoolSeat.position.set(s, 0.74, 0.95);
    barGroup.add(stoolSeat);
  }
  group.add(barGroup);

  // Velvet Stanchions + Draped Velvet Ropes framing the VIP pit
  const stanchionSpots = [
    [-3.4, 3.2],
    [3.4, 3.2],
    [3.4, -3.2],
    [-3.4, -3.2],
  ];
  for (let i = 0; i < stanchionSpots.length; i++) {
    const [sx, sz] = stanchionSpots[i];
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.95, 14), goldMat);
    post.position.set(sx, 0.475, sz);
    group.add(post);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.04, 18), goldMat);
    base.position.set(sx, 0.02, sz);
    group.add(base);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 14), goldMat);
    finial.position.set(sx, 0.98, sz);
    group.add(finial);

    // Velvet rope connecting side posts (left side & right side, leaving front/back open)
    if (i === 1 || i === 3) {
      const prev = stanchionSpots[i - 1];
      const next = stanchionSpots[(i + 1) % 4];
      const p1 = new THREE.Vector3(next[0], 0.86, next[1]);
      const p2 = new THREE.Vector3(sx, 0.86, sz);
      const mid = p1.clone().add(p2).multiplyScalar(0.5);
      mid.y -= 0.22;
      const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
      const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.024, 8, false), velvetRopeMat);
      rope.castShadow = true;
      group.add(rope);
    }
  }

  // Cinematic Three-Point Lighting with Strong Real-Time Shadows
  const hemi = new THREE.HemisphereLight(0xffe9c8, 0x0b0a10, 0.28);
  group.add(hemi);

  // Primary angled overhead spotlight casting crisp diagonal shadows from chips, cards, wheel, and players onto felt & floor
  const tableSpot = new THREE.SpotLight(0xfff0d2, 46, 14, Math.PI / 4.2, 0.48, 1.35);
  tableSpot.position.set(0.95, 3.35, 1.05);
  tableSpot.target.position.set(0, 0.78, 0);
  tableSpot.castShadow = true;
  tableSpot.shadow.mapSize.set(2048, 2048);
  tableSpot.shadow.camera.near = 1.2;
  tableSpot.shadow.camera.far = 7.5;
  tableSpot.shadow.bias = -0.0001;
  tableSpot.shadow.normalBias = 0.0012;
  group.add(tableSpot);
  group.add(tableSpot.target);

  // Secondary cross-angle shadow key light casting crisp side shadows across chairs, carpet & characters
  const sideKeySpot = new THREE.SpotLight(0xffdfb0, 28, 14, Math.PI / 3.8, 0.55, 1.4);
  sideKeySpot.position.set(-2.6, 3.8, 1.9);
  sideKeySpot.target.position.set(0.1, 0.85, -0.35);
  sideKeySpot.castShadow = true;
  sideKeySpot.shadow.mapSize.set(1024, 1024);
  sideKeySpot.shadow.camera.near = 1.5;
  sideKeySpot.shadow.camera.far = 9.5;
  sideKeySpot.shadow.bias = -0.00015;
  sideKeySpot.shadow.normalBias = 0.002;
  group.add(sideKeySpot);
  group.add(sideKeySpot.target);

  // Gentle facial fill so Arthur & Bro stay readable without washing out shadows
  const faceKey = new THREE.SpotLight(0xffe4be, 10, 9, Math.PI / 3.5, 0.65, 1.4);
  faceKey.position.set(0, 2.75, 1.85);
  faceKey.target.position.set(0, 1.35, -1.15);
  group.add(faceKey);
  group.add(faceKey.target);

  // Warm rim backlight behind Arthur & Bro for silhouette separation
  const rimLight = new THREE.PointLight(0xffb74d, 10, 7, 1.6);
  rimLight.position.set(0, 2.5, -2.55);
  group.add(rimLight);

  // Chandelier ambient warm glow
  const chandGlow = new THREE.PointLight(0xffd088, 9, 14, 1.5);
  chandGlow.position.set(0, 4.35, 0);
  group.add(chandGlow);

  // Accent lights for slots & bar
  const slotLight = new THREE.PointLight(0x38bdf8, 14, 11, 1.5);
  slotLight.position.set(-7.5, 2.4, 0);
  group.add(slotLight);

  const barLight = new THREE.PointLight(0xf59e0b, 22, 13, 1.45);
  barLight.position.set(5.5, 2.8, -8.5);
  group.add(barLight);

  scene.fog = new THREE.FogExp2(0x09070b, 0.028);
  scene.add(group);

  return {
    group,
    update(t) {
      for (const fn of animatables) fn(t);
    },
  };
}
