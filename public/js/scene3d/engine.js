import * as THREE from 'three';
import { buildCasinoEnvironment } from './casino-room.js';
import { CasinoCast } from './characters.js';
import { LobbyTable3D, RouletteTable3D, BaccaratTable3D, BlackjackTable3D } from './tables.js';

export class Casino3DEngine {
  constructor(container, { onTableInteract, onLookChange }) {
    this.container = container;
    this.onTableInteract = onTableInteract;
    this.onLookChange = onLookChange;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07060a);

    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.1, 45);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    container.appendChild(this.renderer.domElement);

    // Environment & Cast
    this.roomEnv = buildCasinoEnvironment(this.scene, this.renderer);
    this.cast = new CasinoCast(this.scene);
    this.voiceLevelProvider = null;

    // Tables
    this.tables = {
      lobby: new LobbyTable3D(),
      roulette: new RouletteTable3D(),
      baccarat: new BaccaratTable3D(),
      blackjack: new BlackjackTable3D(),
    };
    for (const tbl of Object.values(this.tables)) {
      tbl.group.visible = false;
      this.scene.add(tbl.group);
    }
    this.currentMode = 'lobby';
    this.tables.lobby.group.visible = true;

    // Seated First-Person Camera Rig
    // Default looks slightly down across the table toward Arthur & Bro
    this.basePos = new THREE.Vector3(0, 1.54, 1.38);
    this.leanOffset = new THREE.Vector3(0, 0, 0);
    this.yaw = 0; // 0 = looking -Z across table
    this.pitch = -0.30;
    this.targetYaw = 0;
    this.targetPitch = -0.30;
    this.targetFov = 58;
    this.keysDown = new Set();

    // Drag & Hover Raycaster
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.hoveredHit = null;
    this.isDragging = false;
    this.dragMoved = false;
    this.lastPointer = { x: 0, y: 0 };
    this.lastLookBroadcast = 0;

    this.tooltipEl = document.getElementById('hud-3d-tooltip');

    this.bindEvents();
    this.clock = new THREE.Clock();
    this.animate();
  }

  setCameraPreset(preset) {
    if (preset === 'table') {
      this.targetYaw = 0;
      this.targetPitch = -0.30;
      this.targetFov = 58;
      this.leanOffset.set(0, 0, 0);
    } else if (preset === 'bro') {
      this.targetYaw = -0.22;
      this.targetPitch = -0.05;
      this.targetFov = 46;
    } else if (preset === 'arthur') {
      this.targetYaw = 0.24;
      this.targetPitch = 0.04;
      this.targetFov = 46;
    } else if (preset === 'room') {
      this.targetYaw = 0.85;
      this.targetPitch = 0.08;
      this.targetFov = 66;
    }
  }

  bindEvents() {
    const dom = this.renderer.domElement;

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    dom.addEventListener('contextmenu', (e) => e.preventDefault());

    dom.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.dragMoved = false;
      this.dragButton = e.button;
      this.lastPointer = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('pointermove', (e) => {
      // Update raycast pointer
      this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;

      if (this.isDragging) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        if (Math.hypot(dx, dy) > 3) this.dragMoved = true;

        // Right-drag ALWAYS looks around; left-drag looks around once moved > 4px
        if (this.dragButton === 2 || this.dragMoved) {
          this.targetYaw = THREE.MathUtils.clamp(this.targetYaw + dx * 0.0045, -2.6, 2.6);
          this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dy * 0.004, -1.05, 0.85);
          this.broadcastLook();
        }
        this.lastPointer = { x: e.clientX, y: e.clientY };
      } else {
        this.updateHover(e.clientX, e.clientY);
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (this.isDragging && e.button === 0 && !this.dragMoved && e.target === dom) {
        this.handleTableClick();
      }
      this.isDragging = false;
    });

    dom.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.targetFov = THREE.MathUtils.clamp(this.targetFov + e.deltaY * 0.025, 36, 70);
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      const k = e.key.toLowerCase();
      this.keysDown.add(k);
      if (k === '1' || k === 'r') this.setCameraPreset('table');
      if (k === '2') this.setCameraPreset('bro');
      if (k === '3') this.setCameraPreset('arthur');
      if (k === '4') this.setCameraPreset('room');
    });

    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.key.toLowerCase());
    });
  }

  broadcastLook() {
    const now = performance.now();
    if (now - this.lastLookBroadcast > 90) {
      this.lastLookBroadcast = now;
      if (this.onLookChange) this.onLookChange(this.targetYaw, this.targetPitch);
    }
  }

  updateHover(clientX, clientY) {
    const activeTable = this.tables[this.currentMode];
    if (!activeTable || !activeTable.interactables) return;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(activeTable.interactables, false);

    // Clear previous hover highlight
    if (this.hoveredHit) {
      const ud = this.hoveredHit.userData;
      if (ud.hoverMesh) ud.hoverMesh.material.opacity = 0;
      if (ud.ring) ud.ring.scale.setScalar(1);
    }

    if (hits.length > 0) {
      this.hoveredHit = hits[0].object;
      const ud = this.hoveredHit.userData;
      if (ud.hoverMesh) ud.hoverMesh.material.opacity = 0.28;
      if (ud.ring) ud.ring.scale.setScalar(1.1);
      this.renderer.domElement.style.cursor = 'pointer';
      if (this.tooltipEl && ud.tooltip) {
        this.tooltipEl.textContent = ud.tooltip;
        this.tooltipEl.style.left = `${clientX + 14}px`;
        this.tooltipEl.style.top = `${clientY - 12}px`;
        this.tooltipEl.classList.remove('hidden');
      }
    } else {
      this.hoveredHit = null;
      this.renderer.domElement.style.cursor = 'grab';
      if (this.tooltipEl) this.tooltipEl.classList.add('hidden');
    }
  }

  handleTableClick() {
    const activeTable = this.tables[this.currentMode];
    if (!activeTable || !activeTable.interactables) return;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(activeTable.interactables, false);
    if (hits.length > 0 && this.onTableInteract) {
      this.onTableInteract(hits[0].object.userData);
    }
  }

  syncRoomState(roomState) {
    if (!roomState) return;
    const mode = roomState.currentGame || 'lobby';
    if (mode !== this.currentMode) {
      Object.entries(this.tables).forEach(([k, tbl]) => {
        tbl.group.visible = k === mode;
      });
      this.currentMode = mode;
      this.cast.setStationLayout(mode);
      this.cast.triggerArthurGesture();
      if (this.tooltipEl) this.tooltipEl.classList.add('hidden');
    }

    this.cast.updatePlayers(roomState);

    if (mode === 'roulette') this.tables.roulette.syncState(roomState);
    else if (mode === 'baccarat') this.tables.baccarat.syncState(roomState);
    else if (mode === 'blackjack') this.tables.blackjack.syncState(roomState);
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    // Seated head lean & look via WASD / Arrow keys (constrained to your chair!)
    const lookSpeed = 1.6 * dt;
    if (this.keysDown.has('arrowleft')) { this.targetYaw = THREE.MathUtils.clamp(this.targetYaw + lookSpeed, -2.6, 2.6); this.broadcastLook(); }
    if (this.keysDown.has('arrowright')) { this.targetYaw = THREE.MathUtils.clamp(this.targetYaw - lookSpeed, -2.6, 2.6); this.broadcastLook(); }
    if (this.keysDown.has('arrowup')) { this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + lookSpeed * 0.7, -1.05, 0.85); this.broadcastLook(); }
    if (this.keysDown.has('arrowdown')) { this.targetPitch = THREE.MathUtils.clamp(this.targetPitch - lookSpeed * 0.7, -1.05, 0.85); this.broadcastLook(); }

    const leanSpeed = 0.75 * dt;
    if (this.keysDown.has('w')) this.leanOffset.z = Math.max(-0.28, this.leanOffset.z - leanSpeed);
    if (this.keysDown.has('s')) this.leanOffset.z = Math.min(0.14, this.leanOffset.z + leanSpeed);
    if (this.keysDown.has('a')) this.leanOffset.x = Math.max(-0.24, this.leanOffset.x - leanSpeed);
    if (this.keysDown.has('d')) this.leanOffset.x = Math.min(0.24, this.leanOffset.x + leanSpeed);

    // Smooth camera interpolation
    this.yaw = THREE.MathUtils.lerp(this.yaw, this.targetYaw, Math.min(1, dt * 10));
    this.pitch = THREE.MathUtils.lerp(this.pitch, this.targetPitch, Math.min(1, dt * 10));
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.targetFov, Math.min(1, dt * 8));
    this.camera.updateProjectionMatrix();

    this.camera.position.set(
      this.basePos.x + this.leanOffset.x,
      this.basePos.y + Math.sin(elapsed * 1.4) * 0.004,
      this.basePos.z + this.leanOffset.z
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;

    // Update room, characters, and active table
    if (this.voiceLevelProvider) {
      const levels = this.voiceLevelProvider();
      this.cast.setBroVoiceLevel(levels.remote || 0);
    }
    this.roomEnv.update(elapsed);
    this.cast.update(elapsed, dt);
    if (this.tables[this.currentMode]?.update) {
      this.tables[this.currentMode].update(elapsed, dt);
    }

    this.renderer.render(this.scene, this.camera);
  }
}
