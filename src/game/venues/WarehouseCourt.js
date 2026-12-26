import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createBallCart,
  createCrowdController,
  createSharedScoreboardCanvas,
} from './VenueCommon.js';

/**
 * Venue #3: WarehouseCourt (③ 倉庫改建排球場 — 室內場・新增)
 * - Raw industrial underground street-training warehouse vibe!
 * - Weathered mottled concrete walls, exposed dark steel roof trusses & corrugated roller-shutter doors (捲簾大門)
 * - Matte interlocking rubber gym mat floor with bold industrial hazard striping
 * - Hanging industrial cage lamps + exported lightFixturePositions for Glare system
 */

function createMottledConcreteTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#5c6470';
  ctx.fillRect(0, 0, 512, 512);

  // Weathered stains & concrete formwork seams
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.09)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 8 + Math.random() * 26, 8 + Math.random() * 26);
  }
  ctx.strokeStyle = 'rgba(15,23,42,0.22)';
  ctx.lineWidth = 3;
  for (let y = 0; y < 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRubberMatTexture(baseHex = '#2c3542') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Speckled recycled rubber crumb tiles
  for (let i = 0; i < 800; i++) {
    const r = Math.random();
    ctx.fillStyle = r < 0.4 ? 'rgba(248,250,252,0.07)' : r < 0.7 ? 'rgba(249,115,22,0.06)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.24)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShutterDoorTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 12) {
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, y, 256, 5);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, y + 9, 256, 3);
  }
  // Yellow-black hazard bottom warning stripe
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 232, 256, 24);
  ctx.fillStyle = '#0f172a';
  for (let x = -24; x < 280; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 232);
    ctx.lineTo(x + 14, 232);
    ctx.lineTo(x + 2, 256);
    ctx.lineTo(x - 12, 256);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class WarehouseCourt {
  constructor(scene) {
    this.id = 'warehouse_court';
    this.displayName = '倉庫改建排球場';
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.elapsed = 0;
    this.lightFixturePositions = [];

    this._buildLighting();
    this._buildWarehouseShell();
    this._buildRubberFloor();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0xf59e0b, padColor: 0x1e293b, tapeColor: 0xfacc15 });
    this._buildIndustrialProps();
    this._buildScoreboard();
    this._buildStreetCrowd();
  }

  _buildLighting() {
    this.scene.background = new THREE.Color(0x161b24);
    this.scene.fog = new THREE.Fog(0x161b24, 34, 76);

    const hemi = new THREE.HemisphereLight(0xfef3c7, 0x1e293b, 0.88);
    this.group.add(hemi);

    const key = new THREE.DirectionalLight(0xffe6b8, 1.95);
    key.position.set(8, 14, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 48;
    key.shadow.camera.left = -15;
    key.shadow.camera.right = 15;
    key.shadow.camera.top = 16;
    key.shadow.camera.bottom = -16;
    key.shadow.bias = -0.0005;
    this.group.add(key);

    const rimFill = new THREE.DirectionalLight(0x93c5fd, 0.52);
    rimFill.position.set(-10, 11, -10);
    this.group.add(rimFill);

    // Hanging Industrial High-Bay Cage Lamps with warm sodium/LED glow!
    const domeMat = createCelMaterial({ color: 0x334155, bands: 2 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.055,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    [-7.5, 0, 7.5].forEach((z) => {
      [-3.8, 3.8].forEach((x) => {
        this.lightFixturePositions.push(new THREE.Vector3(x, 10.2, z));
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.8, 6), domeMat);
        cord.position.set(x, 11.2, z);
        const shade = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.42, 10), domeMat);
        shade.position.set(x, 10.35, z);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), bulbMat);
        bulb.position.set(x, 10.12, z);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(3.8, 9.6, 12, 1, true), coneMat);
        cone.position.set(x, 5.3, z);
        this.group.add(cord, shade, bulb, cone);
      });
    });
  }

  _buildWarehouseShell() {
    const concMat = createCelMaterial({
      map: createMottledConcreteTexture(),
      bands: 2,
      shadowTint: 0x1e2530,
      rimStrength: 0.05,
    });
    const steelMat = createCelMaterial({ color: 0x262f3d, bands: 2, rimStrength: 0.2 });
    const roofMat = createCelMaterial({ color: 0x1c2330, bands: 2 });

    // Concrete Warehouse Enclosure (28m x 36m)
    [
      [0, 6.2, -18, 28, 12.4, 0.6],
      [0, 6.2, 18, 28, 12.4, 0.6],
      [-14, 6.2, 0, 0.6, 12.4, 36],
      [14, 6.2, 0, 0.6, 12.4, 36],
    ].forEach(([x, y, z, w, h, d]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concMat);
      m.position.set(x, y, z);
      this.group.add(m);
    });

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(29, 37), roofMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 12.2;
    this.group.add(ceiling);

    // Exposed Heavy Industrial Metal Roof Trusses & I-Beam Columns!
    for (let z = -15; z <= 15; z += 6) {
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(27.5, 0.36, 0.28), steelMat);
      topBar.position.set(0, 11.8, z);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(27.5, 0.24, 0.24), steelMat);
      botBar.position.set(0, 10.8, z);
      this.group.add(topBar, botBar);
      for (let x = -11; x <= 11; x += 3.6) {
        const diag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.14), steelMat);
        diag.position.set(x, 11.3, z);
        diag.rotation.z = x % 2 === 0 ? 0.45 : -0.45;
        this.group.add(diag);
      }
      // Vertical steel columns against walls
      [-13.5, 13.5].forEach((cx) => {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 12, 0.42), steelMat);
        col.position.set(cx, 6.0, z);
        this.group.add(col);
      });
    }

    // Iconic Corrugated Metal Roller-Shutter Gates (捲簾大門) on Left & Far Walls!
    const shutterMat = createCelMaterial({ map: createShutterDoorTexture(), bands: 2, shadowTint: 0x1e293b });
    const gateSide = new THREE.Mesh(new THREE.BoxGeometry(0.25, 5.2, 6.4), shutterMat);
    gateSide.position.set(-13.6, 2.6, -2.5);
    const gateBack = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.2, 0.25), shutterMat);
    gateBack.position.set(5.5, 2.6, -17.6);
    this.group.add(gateSide, gateBack);
  }

  _buildRubberFloor() {
    const outerRubber = createCelMaterial({
      map: createRubberMatTexture('#252d3a'),
      bands: 2,
      shadowTint: 0x111827,
      specStrength: 0.08,
    });
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(28, 36), outerRubber);
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -0.018;
    outer.receiveShadow = true;
    this.group.add(outer);

    const innerRubber = createCelMaterial({
      map: createRubberMatTexture('#394659'),
      bands: 3,
      shadowTint: 0x1a2230,
      highlightBoost: 1.08,
      specStrength: 0.12,
    });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(COURT.WIDTH + 0.14, 0.036, COURT.LENGTH + 0.14), innerRubber);
    slab.position.y = -0.018;
    slab.receiveShadow = true;
    addInvertedHullOutline(slab, { color: 0x090d16, thickness: 0.025, distanceScale: 0.001 });
    this.group.add(slab);

    // Bold Street-Yellow Court Tape Lines!
    addStandardCourtLines(this.group, 0xfacc15, 0.08, 0.007);
  }

  _buildIndustrialProps() {
    const crateMat = createCelMaterial({ color: 0x92400e, bands: 2 });
    const barrelMat = createCelMaterial({ color: 0xb91c1c, bands: 2 });
    // Wooden shipping crates & oil drums tucked near the warehouse corners
    [
      [-10.5, 0.65, -13.5, 1.4, 1.3, 1.4],
      [-11.8, 0.5, -11.6, 1.1, 1.0, 1.2],
      [10.8, 0.65, 12.2, 1.5, 1.3, 1.5],
    ].forEach(([x, y, z, w, h, d]) => {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), crateMat);
      crate.position.set(x, y, z);
      addInvertedHullOutline(crate, { color: 0x090d16, thickness: 0.02, distanceScale: 0 });
      this.group.add(crate);
    });
    [
      [11.2, -12.5],
      [10.1, -13.4],
    ].forEach(([bx, bz]) => {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.05, 10), barrelMat);
      barrel.position.set(bx, 0.525, bz);
      this.group.add(barrel);
    });
    createBallCart(this.group, 7.6, 4.2, -0.4);
  }

  _buildScoreboard() {
    this.sb = createSharedScoreboardCanvas();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(5.4, 1.8, 0.24),
      createCelMaterial({ color: 0x0f172a, bands: 2 })
    );
    frame.position.set(-4.2, 6.2, -17.5);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 1.54), new THREE.MeshBasicMaterial({ map: this.sb.tex }));
    screen.position.set(-4.2, 6.2, -17.35);
    this.group.add(frame, screen);
    this.updateScoreboard3D(0, 0, 'WAREHOUSE 3v3', 0, 0);
  }

  _buildStreetCrowd() {
    // Underground street-volleyball regulars packed organically around court edges (Row 1 seated -> Row 2-3 standing!)
    this.crowd = createCrowdController(this.group, [0x0f172a, 0x334155, 0xf97316, 0x991b1b, 0xfacc15, 0xf8fafc], 0xfde68a);
    [-1, 1].forEach((side) => {
      this.crowd.spawnOrganicGallery({
        axis: 'z',
        range: [-8.8, 8.8],
        frontCoord: side * 8.1,
        outwardSign: side,
        faceYaw: side === -1 ? Math.PI / 2 : -Math.PI / 2,
        baseY: 0,
        rows: 3,
        rowSpacing: 0.96,
        rowDensities: [0.76, 0.48, 0.24],
        rowBaseSteps: [1.05, 1.28, 1.6],
        stickProb: 0.1,
        rowPostures: ['seated', 'standing', 'standing'],
      });
    });
    this.crowd.spawnOrganicGallery({
      axis: 'x',
      range: [-5.8, 5.8],
      frontCoord: -13.6,
      outwardSign: -1,
      faceYaw: 0,
      baseY: 0,
      rows: 2,
      rowSpacing: 0.95,
      rowDensities: [0.68, 0.36],
      rowBaseSteps: [1.15, 1.45],
      stickProb: 0.12,
      rowPostures: ['seated', 'standing'],
    });
  }

  updateScoreboard3D(pScore, oScore, label = 'WAREHOUSE 3v3', pSets = 0, oSets = 0) {
    this.sb.draw(pScore, oScore, label, pSets, oSets, '#facc15');
  }

  triggerNetWobble(impactPos = null) {
    this.net.trigger(impactPos);
  }

  triggerCrowdCheer(intensity = 1.0, triggerWave = false) {
    this.crowd.triggerCheer(intensity, triggerWave);
  }

  update(dt) {
    this.elapsed += dt;
    this.net.update(dt);
    this.crowd.update(dt, this.elapsed);
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
