import * as THREE from 'three';
import { COURT } from './constants.js';

function createHardwoodTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#d69e5c';
  ctx.fillRect(0, 0, 512, 512);

  // Maple gym planks
  const plankH = 16;
  for (let y = 0; y < 512; y += plankH) {
    for (let x = 0; x < 512; x += 128) {
      const shade = (Math.random() - 0.5) * 18;
      const r = Math.min(255, Math.max(0, 214 + shade));
      const g = Math.min(255, Math.max(0, 158 + shade * 0.85));
      const b = Math.min(255, Math.max(0, 92 + shade * 0.6));
      ctx.fillStyle = `rgb(${r|0},${g|0},${b|0})`;
      const offset = ((y / plankH) % 2) * 64;
      ctx.fillRect((x + offset) % 512, y, 128, plankH - 1);
    }
    ctx.fillStyle = 'rgba(105, 62, 24, 0.22)';
    ctx.fillRect(0, y + plankH - 1, 512, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 12);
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
    this.scene.background = new THREE.Color(0x0f172a);
    this.scene.fog = new THREE.Fog(0x0f172a, 24, 48);

    const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x334155, 0.95);
    this.scene.add(hemi);

    const mainLight = new THREE.DirectionalLight(0xfffbeb, 1.25);
    mainLight.position.set(6, 16, 8);
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.set(2048, 2048);
    mainLight.shadow.camera.near = 2;
    mainLight.shadow.camera.far = 36;
    mainLight.shadow.camera.left = -12;
    mainLight.shadow.camera.right = 12;
    mainLight.shadow.camera.top = 14;
    mainLight.shadow.camera.bottom = -14;
    mainLight.shadow.bias = -0.0005;
    this.scene.add(mainLight);

    // Overhead gym light fixtures (visual + accent)
    const fixtureMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    [-4, 4].forEach((x) => {
      [-6, 0, 6].forEach((z) => {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 0.7), fixtureMat);
        lamp.position.set(x, 10.6, z);
        this.scene.add(lamp);
      });
    });
  }

  buildArena() {
    // Blue/teal tournament surround floor (expanded for deep serve run-up!)
    const surroundGeo = new THREE.PlaneGeometry(38, 48);
    const surroundMat = new THREE.MeshStandardMaterial({
      color: 0x0e7490,
      roughness: 0.55,
      metalness: 0.05,
    });
    const surround = new THREE.Mesh(surroundGeo, surroundMat);
    surround.rotation.x = -Math.PI / 2;
    surround.position.y = -0.005;
    surround.receiveShadow = true;
    this.scene.add(surround);

    // Stadium walls (pushed further back so player can step way back to serve!)
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.85,
    });
    const backWall1 = new THREE.Mesh(new THREE.BoxGeometry(38, 12, 0.5), wallMat);
    backWall1.position.set(0, 6, -21);
    this.scene.add(backWall1);

    const backWall2 = new THREE.Mesh(new THREE.BoxGeometry(38, 12, 0.5), wallMat);
    backWall2.position.set(0, 6, 21);
    this.scene.add(backWall2);

    const sideWall1 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 12, 42), wallMat);
    sideWall1.position.set(-16.5, 6, 0);
    this.scene.add(sideWall1);

    const sideWall2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 12, 42), wallMat);
    sideWall2.position.set(16.5, 6, 0);
    this.scene.add(sideWall2);

    // Stylized bleachers along left/right sidelines
    const bleacherMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 });
    [-1, 1].forEach((side) => {
      for (let tier = 0; tier < 4; tier++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 22), bleacherMat);
        step.position.set(side * (10.6 + tier * 1.05), 0.35 + tier * 0.55, 0);
        this.scene.add(step);
      }
      // Court-side LED banner board
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.85, 20), railMat);
      board.position.set(side * 8.4, 0.42, 0);
      this.scene.add(board);
    });
  }

  buildCourtFloor() {
    // Maple court surface
    const courtGeo = new THREE.PlaneGeometry(COURT.WIDTH, COURT.LENGTH);
    const courtMat = new THREE.MeshStandardMaterial({
      map: createHardwoodTexture(),
      roughness: 0.38,
      metalness: 0.08,
    });
    const courtMesh = new THREE.Mesh(courtGeo, courtMat);
    courtMesh.rotation.x = -Math.PI / 2;
    courtMesh.receiveShadow = true;
    this.scene.add(courtMesh);

    // Front zone subtle warm tint (3m attack zone)
    const frontGeo = new THREE.PlaneGeometry(COURT.WIDTH, COURT.ATTACK_LINE * 2);
    const frontMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      transparent: true,
      opacity: 0.14,
      roughness: 0.4,
    });
    const frontZone = new THREE.Mesh(frontGeo, frontMat);
    frontZone.rotation.x = -Math.PI / 2;
    frontZone.position.y = 0.002;
    this.scene.add(frontZone);

    // Crisp White Court Lines
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const addLine = (w, l, x, z) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), lineMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.006, z);
      this.scene.add(m);
    };

    const lw = 0.06;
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

    // Top white canvas tape (flush & level with the 2.65m top of the side poles!)
    const topTape = new THREE.Mesh(
      new THREE.BoxGeometry(netWidth, 0.08, 0.045),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 })
    );
    topTape.position.set(0, COURT.NET_HEIGHT - 0.04, 0);
    this.scene.add(topTape);

    // Bottom tape
    const botTape = new THREE.Mesh(
      new THREE.BoxGeometry(netWidth, 0.05, 0.035),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 })
    );
    botTape.position.set(0, COURT.NET_BOTTOM, 0);
    this.scene.add(botTape);

    // Metal side poles + padded covers + red/white antennas
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 });
    const antennaMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 });

    [-1, 1].forEach((side) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 2.65, 16), poleMat);
      pole.position.set(side * (COURT.HALF_WIDTH + 0.55), 1.325, 0);
      pole.castShadow = true;
      this.scene.add(pole);

      // Sideline vertical antenna sticking 0.8m above net
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.8, 10), antennaMat);
      ant.position.set(side * COURT.HALF_WIDTH, COURT.NET_BOTTOM + 0.9, 0);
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
