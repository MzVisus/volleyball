import * as THREE from 'three';
import { COURT } from './constants.js';
import { createCelMaterial, addInvertedHullOutline } from './ToonShader.js';

// High-saturation warm anime orange maple hardwood floor (Haikyuu!! gymnasium aesthetic!)
function createHardwoodTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f28c24';
  ctx.fillRect(0, 0, 512, 512);

  // Vivid anime orange-amber maple gym planks with crisp dark inked plank joints
  const plankH = 16;
  for (let y = 0; y < 512; y += plankH) {
    for (let x = 0; x < 512; x += 128) {
      const shade = (Math.random() - 0.5) * 24;
      const r = Math.min(255, Math.max(0, 245 + shade * 0.65));
      const g = Math.min(255, Math.max(0, 146 + shade * 0.8));
      const b = Math.min(255, Math.max(0, 44 + shade * 0.45));
      ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
      const offset = ((y / plankH) % 2) * 64;
      ctx.fillRect((x + offset) % 512, y, 128, plankH - 1);
      // Subtle stylized anime wood grain streak
      ctx.fillStyle = 'rgba(180, 72, 12, 0.16)';
      ctx.fillRect((x + offset + 12) % 512, y + 5, 86, 2);
      // Plank vertical seam
      ctx.fillStyle = 'rgba(115, 42, 8, 0.42)';
      ctx.fillRect((x + offset) % 512, y, 2, plankH);
    }
    ctx.fillStyle = 'rgba(105, 38, 6, 0.45)';
    ctx.fillRect(0, y + plankH - 2, 512, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNetTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);

  // Mesh grid
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 64);
    ctx.stroke();
  }
  for (let y = 0; y <= 64; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 2);
  return tex;
}

export class CourtBuilder {
  constructor(scene) {
    this.scene = scene;
    this.netMesh = null;
    this.netWobble = 0;
    this.scoreboardCanvas = null;
    this.scoreboardCtx = null;
    this.scoreboardTex = null;

    this.buildLighting();
    this.buildArena();
    this.buildCourtFloor();
    this.buildNet();
    this.buildScoreboard3D();
  }

  buildLighting() {
    // High-School Indoor Gym Afternoon Sunlight Atmosphere (Haikyuu!! visual tension!)
    this.scene.background = new THREE.Color(0x243554);
    this.scene.fog = new THREE.Fog(0x283a5c, 32, 62);

    // Warm cream upper bounce + cool anime indigo floor-shadow fill
    const hemi = new THREE.HemisphereLight(0xfff1d0, 0x263864, 0.92);
    this.scene.add(hemi);

    // High-contrast diagonal warm afternoon sunlight pouring from upper-left gym clerestory windows!
    const mainLight = new THREE.DirectionalLight(0xffdca0, 2.05);
    mainLight.position.set(-15, 14.5, 6.5);
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.set(2048, 2048);
    mainLight.shadow.camera.near = 2;
    mainLight.shadow.camera.far = 42;
    mainLight.shadow.camera.left = -14;
    mainLight.shadow.camera.right = 14;
    mainLight.shadow.camera.top = 15;
    mainLight.shadow.camera.bottom = -15;
    mainLight.shadow.bias = -0.0005;
    this.scene.add(mainLight);

    // Subtle cool back-right fill light so shadowed sides still show sharp cel planes
    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.42);
    fillLight.position.set(12, 9, -10);
    this.scene.add(fillLight);

    // Bright overhead gym fluorescent lamps (catch subtle Bloom glow!)
    const fixtureMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    [-4.2, 4.2].forEach((x) => {
      [-6.5, 0, 6.5].forEach((z) => {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.16, 0.72), fixtureMat);
        lamp.position.set(x, 11.2, z);
        addInvertedHullOutline(lamp, { color: 0x0b0f19, thickness: 0.03, distanceScale: 0 });
        this.scene.add(lamp);
      });
    });

    // High Clerestory Sunlight Windows on Left Gym Wall + Diagonal Golden Anime Sunbeams!
    const windowGlowMat = new THREE.MeshBasicMaterial({ color: 0xffefc2 });
    const frameMat = createCelMaterial({ color: 0x1e293b, bands: 2, rimStrength: 0.1 });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffdfa0,
      transparent: true,
      opacity: 0.065,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    [-11, -4, 3, 10].forEach((z) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.3, 4.4), windowGlowMat);
      win.position.set(-16.18, 9.2, z);
      this.scene.add(win);

      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 4.7), frameMat);
      sill.position.set(-16.1, 8.0, z);
      this.scene.add(sill);

      // Slanted translucent afternoon sunbeam shaft streaming diagonally onto the court!
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 21.0), beamMat);
      beam.position.set(-8.6, 5.1, z + 1.4);
      beam.rotation.y = Math.PI / 2;
      beam.rotation.x = -0.78;
      this.scene.add(beam);
    });
  }

  buildArena() {
    // Deep high-contrast cobalt-navy out-of-bounds surround (makes orange court & white/yellow ball POP!)
    const surroundGeo = new THREE.PlaneGeometry(40, 50);
    const surroundMat = createCelMaterial({
      color: 0x103b66,
      bands: 2,
      shadowTint: 0x1a264a,
      highlightBoost: 1.06,
      rimStrength: 0.0,
      specStrength: 0.04,
    });
    const surround = new THREE.Mesh(surroundGeo, surroundMat);
    surround.rotation.x = -Math.PI / 2;
    surround.position.y = -0.022;
    surround.receiveShadow = true;
    this.scene.add(surround);

    // High-school gymnasium walls (warm sunlit plaster-slate tone so afternoon sunbeams & bleachers read cleanly!)
    const wallMat = createCelMaterial({
      color: 0x4b5e7c,
      bands: 2,
      shadowTint: 0x2c3b59,
      highlightBoost: 1.08,
      rimStrength: 0.04,
      specStrength: 0.0,
    });
    const backWall1 = new THREE.Mesh(new THREE.BoxGeometry(40, 14, 0.5), wallMat);
    backWall1.position.set(0, 7, -22);
    this.scene.add(backWall1);

    const backWall2 = new THREE.Mesh(new THREE.BoxGeometry(40, 14, 0.5), wallMat);
    backWall2.position.set(0, 7, 22);
    this.scene.add(backWall2);

    const sideWall1 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 14, 44), wallMat);
    sideWall1.position.set(-16.5, 7, 0);
    this.scene.add(sideWall1);

    const sideWall2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 14, 44), wallMat);
    sideWall2.position.set(16.5, 7, 0);
    this.scene.add(sideWall2);

    // Stylized cel-shaded anime bleachers & court-side boards with crisp black ink outlines!
    const bleacherMat = createCelMaterial({ color: 0x3b4d6b, bands: 2, rimStrength: 0.12 });
    const railMat = createCelMaterial({ color: 0x0ea5e9, bands: 2, rimStrength: 0.25 });
    [-1, 1].forEach((side) => {
      for (let tier = 0; tier < 4; tier++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 22), bleacherMat);
        step.position.set(side * (10.6 + tier * 1.05), 0.35 + tier * 0.55, 0);
        addInvertedHullOutline(step, { color: 0x0b0f19, thickness: 0.025, distanceScale: 0.001 });
        this.scene.add(step);
      }
      // Court-side LED banner board
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.85, 20), railMat);
      board.position.set(side * 8.4, 0.42, 0);
      addInvertedHullOutline(board, { color: 0x0b0f19, thickness: 0.024, distanceScale: 0.001 });
      this.scene.add(board);
    });
  }

  buildCourtFloor() {
    // High-saturation warm anime orange maple court slab with Cel Shader + Black Inverted-Hull Outline!
    const courtGeo = new THREE.BoxGeometry(COURT.WIDTH + 0.18, 0.04, COURT.LENGTH + 0.18);
    const courtMat = createCelMaterial({
      map: createHardwoodTexture(),
      bands: 3,
      shadowTint: 0x4b3d6e,
      highlightBoost: 1.12,
      rimStrength: 0.0,
      specStrength: 0.16,
      specThreshold: 0.94,
    });
    const courtMesh = new THREE.Mesh(courtGeo, courtMat);
    courtMesh.position.y = -0.02;
    courtMesh.receiveShadow = true;
    addInvertedHullOutline(courtMesh, { color: 0x090d16, thickness: 0.035, distanceScale: 0.001 });
    this.scene.add(courtMesh);

    // Front 3m attack zone warm vivid orange highlight
    const frontGeo = new THREE.PlaneGeometry(COURT.WIDTH, COURT.ATTACK_LINE * 2);
    const frontMat = new THREE.MeshBasicMaterial({
      color: 0xff6b00,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const frontZone = new THREE.Mesh(frontGeo, frontMat);
    frontZone.rotation.x = -Math.PI / 2;
    frontZone.position.y = 0.003;
    this.scene.add(frontZone);

    // Vivid pure glowing white court lines (high clarity against warm orange planks!)
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const addLine = (w, l, x, z) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), lineMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.007, z);
      this.scene.add(m);
    };

    const lw = 0.075;
    // Outer boundary
    addLine(COURT.WIDTH + lw, lw, 0, -COURT.HALF_LENGTH);
    addLine(COURT.WIDTH + lw, lw, 0, COURT.HALF_LENGTH);
    addLine(lw, COURT.LENGTH, -COURT.HALF_WIDTH, 0);
    addLine(lw, COURT.LENGTH, COURT.HALF_WIDTH, 0);
    // Center line
    addLine(COURT.WIDTH, lw, 0, 0);
    // 3m Attack lines
    addLine(COURT.WIDTH, lw, 0, COURT.ATTACK_LINE);
    addLine(COURT.WIDTH, lw, 0, -COURT.ATTACK_LINE);
  }

  buildNet() {
    const netHeightSpan = COURT.NET_HEIGHT - COURT.NET_BOTTOM;
    const netWidth = COURT.WIDTH + 0.6;

    // Net mesh
    const netGeo = new THREE.PlaneGeometry(netWidth, netHeightSpan, 18, 4);
    const netMat = new THREE.MeshStandardMaterial({
      map: createNetTexture(),
      transparent: true,
      side: THREE.DoubleSide,
      roughness: 0.8,
      alphaTest: 0.05,
    });
    this.netMesh = new THREE.Mesh(netGeo, netMat);
    this.netMesh.position.set(0, COURT.NET_BOTTOM + netHeightSpan / 2, 0);
    this.scene.add(this.netMesh);

    // Top white canvas tape (flush & level with the 2.50m top of the side poles!)
    const topTape = new THREE.Mesh(
      new THREE.BoxGeometry(netWidth, 0.08, 0.048),
      createCelMaterial({ color: 0xffffff, bands: 2, rimStrength: 0.15, specStrength: 0.1 })
    );
    topTape.position.set(0, COURT.NET_HEIGHT - 0.04, 0);
    addInvertedHullOutline(topTape, { color: 0x090d16, thickness: 0.012, distanceScale: 0.0012 });
    this.scene.add(topTape);

    // Bottom tape
    const botTape = new THREE.Mesh(
      new THREE.BoxGeometry(netWidth, 0.05, 0.036),
      createCelMaterial({ color: 0xf1f5f9, bands: 2, rimStrength: 0.1 })
    );
    botTape.position.set(0, COURT.NET_BOTTOM, 0);
    addInvertedHullOutline(botTape, { color: 0x090d16, thickness: 0.01, distanceScale: 0.001 });
    this.scene.add(botTape);

    // Cel-Shaded Metal Side Poles (flush at 2.50m NET_HEIGHT!) + Crisp Black Inverted-Hull Outlines + Red Antennas
    const poleMat = createCelMaterial({
      color: 0x0ea5e9,
      bands: 3,
      shadowTint: 0x1e3a6e,
      rimStrength: 0.45,
      specStrength: 0.25,
    });
    const antennaMat = createCelMaterial({ color: 0xf43f5e, bands: 2, rimStrength: 0.35 });
    const poleH = COURT.NET_HEIGHT;

    [-1, 1].forEach((side) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, poleH, 16), poleMat);
      pole.position.set(side * (COURT.HALF_WIDTH + 0.55), poleH / 2, 0);
      pole.castShadow = true;
      addInvertedHullOutline(pole, { color: 0x090d16, thickness: 0.018, distanceScale: 0.002 });
      this.scene.add(pole);

      // Sideline vertical antenna sticking 0.8m above net
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.8, 10), antennaMat);
      ant.position.set(side * COURT.HALF_WIDTH, COURT.NET_BOTTOM + 0.9, 0);
      addInvertedHullOutline(ant, { color: 0x090d16, thickness: 0.007, distanceScale: 0.001 });
      this.scene.add(ant);
    });
  }

  buildScoreboard3D() {
    this.scoreboardCanvas = document.createElement('canvas');
    this.scoreboardCanvas.width = 512;
    this.scoreboardCanvas.height = 160;
    this.scoreboardCtx = this.scoreboardCanvas.getContext('2d');
    this.scoreboardTex = new THREE.CanvasTexture(this.scoreboardCanvas);
    this.scoreboardTex.colorSpace = THREE.SRGBColorSpace;

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 2.3, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.3 })
    );
    frame.position.set(0, 6.8, -20.5);
    this.scene.add(frame);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 2.0),
      new THREE.MeshBasicMaterial({ map: this.scoreboardTex })
    );
    screen.position.set(0, 6.8, -20.32);
    this.scene.add(screen);

    this.updateScoreboard3D(0, 0, '3v3 MATCH');
  }

  updateScoreboard3D(playerScore, oppScore, label = '3v3 MATCH') {
    const ctx = this.scoreboardCtx;
    ctx.fillStyle = '#090f1d';
    ctx.fillRect(0, 0, 512, 160);

    // Header
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, 256, 34);

    // Blue team
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('BLUE (YOU)', 118, 72);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px monospace';
    ctx.fillText(String(playerScore).padStart(2, '0'), 118, 138);

    // Divider
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 48px monospace';
    ctx.fillText(':', 256, 132);

    // Red team
    ctx.fillStyle = '#fb7185';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('RED (AI)', 394, 72);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px monospace';
    ctx.fillText(String(oppScore).padStart(2, '0'), 394, 138);

    this.scoreboardTex.needsUpdate = true;
  }

  triggerNetWobble() {
    this.netWobble = 1.0;
  }

  update(dt) {
    if (this.netWobble > 0.001 && this.netMesh) {
      this.netWobble = Math.max(0, this.netWobble - dt * 2.4);
      this.netMesh.position.z = Math.sin(performance.now() * 0.045) * 0.06 * this.netWobble;
    } else if (this.netMesh) {
      this.netMesh.position.z = 0;
    }
  }
}
