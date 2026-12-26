import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createCrowdController,
  createMatchOfficialsSystem,
  createSharedScoreboardCanvas,
} from './VenueCommon.js';

/**
 * Venue #1: AnimeVolleyballGym (① 全國大賽體育館 — 室內場・重製優化版)
 * - Fixed grand arena proportions & bright, vivid stadium lighting (no longer dark/cramped!)
 * - High vaulted steel-truss roof (17.5m), multi-tier wrap-around spectator stands (~80% full!)
 * - Giant 4-sided suspended center-court LED Jumbotron + court-side LED board
 * - Authentic Olympic/Nationals Blue-Outer & Orange-Inner TaraFlex professional sport mat
 * - Dramatic overhead arena spotlight cones + exported lightFixturePositions for Glare system
 */

function createTaraFlexTexture(baseHex, grainLight = 'rgba(255,255,255,0.06)', grainDark = 'rgba(15,23,42,0.05)') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle TaraFlex matte athletic vinyl micro-stipple & heat-welded seam lines
  for (let i = 0; i < 620; i++) {
    ctx.fillStyle = i % 2 === 0 ? grainLight : grainDark;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 4, 3 + Math.random() * 4);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBannerTexture(text, bgHex, fgHex, accentHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = fgHex;
  ctx.font = '900 54px "Noto Sans TC", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class AnimeVolleyballGym {
  constructor(scene) {
    this.id = 'anime_gym';
    this.displayName = '全國大賽體育館';
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.elapsed = 0;
    this.lightFixturePositions = [];

    this._buildArenaLighting();
    this._buildGrandArchitecture();
    this._buildTaraFlexFloor();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0x0ea5e9, padColor: 0xf97316, tapeColor: 0xffffff });
    this._buildCourtSideProps();
    this._buildSuspendedJumbotron();
    this._buildArenaCrowd();
  }

  _buildArenaLighting() {
    this.scene.background = new THREE.Color(0x162238);
    this.scene.fog = new THREE.Fog(0x18253d, 48, 105);

    // Bright, high-contrast enclosed Nationals championship lighting (ZERO windows, ZERO blinding glare!)
    const hemi = new THREE.HemisphereLight(0xf8fbff, 0x26354d, 1.24);
    this.group.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff9ee, 2.28);
    keyLight.position.set(11, 21, 9);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 55;
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 18;
    keyLight.shadow.camera.bottom = -18;
    keyLight.shadow.bias = -0.0005;
    this.group.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xcfe5ff, 0.96);
    fillLight.position.set(-14, 16, -12);
    this.group.add(fillLight);

    // Overhead high-bay arena spotlight banks + crisp volumetric spotlight beams!
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const housingMat = createCelMaterial({ color: 0x1e293b, bands: 2 });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xf0f9ff,
      transparent: true,
      opacity: 0.055,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const fixtureCoords = [
      [-8.5, 15.8, -10.5],
      [8.5, 15.8, -10.5],
      [-8.5, 15.8, 0],
      [8.5, 15.8, 0],
      [-8.5, 15.8, 10.5],
      [8.5, 15.8, 10.5],
    ];
    fixtureCoords.forEach(([fx, fy, fz]) => {
      this.lightFixturePositions.push(new THREE.Vector3(fx, fy, fz));
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.34, 0.9), housingMat);
      box.position.set(fx, fy + 0.16, fz);
      const lens = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 0.7), lampMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(fx, fy - 0.02, fz);
      this.group.add(box, lens);

      // Dramatic Nationals Arena Spotlight Beam angling toward the court!
      const cone = new THREE.Mesh(new THREE.ConeGeometry(4.4, 15.6, 14, 1, true), beamMat);
      cone.position.set(fx * 0.65, fy * 0.5, fz * 0.72);
      cone.rotation.z = fx > 0 ? -0.22 : 0.22;
      this.group.add(cone);
    });
  }

  _buildGrandArchitecture() {
    // Tall vaulted steel-truss roof dome (17.5m high!)
    const wallMat = createCelMaterial({ color: 0x26354d, bands: 2, shadowTint: 0x131d30, rimStrength: 0.08 });
    const roofMat = createCelMaterial({ color: 0x182336, bands: 2, shadowTint: 0x0d1421, rimStrength: 0.05 });
    const trussMat = createCelMaterial({ color: 0x64748b, bands: 2, rimStrength: 0.25 });

    // Perimeter outer arena shell (52m x 60m)
    const wallN = new THREE.Mesh(new THREE.BoxGeometry(52, 18.5, 0.8), wallMat);
    wallN.position.set(0, 9.25, -30);
    const wallS = new THREE.Mesh(new THREE.BoxGeometry(52, 18.5, 0.8), wallMat);
    wallS.position.set(0, 9.25, 30);
    const wallW = new THREE.Mesh(new THREE.BoxGeometry(0.8, 18.5, 60), wallMat);
    wallW.position.set(-26, 9.25, 0);
    const wallE = new THREE.Mesh(new THREE.BoxGeometry(0.8, 18.5, 60), wallMat);
    wallE.position.set(26, 9.25, 0);
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(54, 62), roofMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 18.2;
    this.group.add(wallN, wallS, wallW, wallE, ceiling);

    // High Steel Arch Trusses spanning the entire dome ceiling!
    for (let z = -22; z <= 22; z += 7.3) {
      const mainChord = new THREE.Mesh(new THREE.BoxGeometry(50, 0.42, 0.36), trussMat);
      mainChord.position.set(0, 17.0, z);
      const lowerChord = new THREE.Mesh(new THREE.BoxGeometry(48, 0.26, 0.28), trussMat);
      lowerChord.position.set(0, 15.85, z);
      this.group.add(mainChord, lowerChord);
      for (let x = -20; x <= 20; x += 5) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.25, 0.18), trussMat);
        strut.position.set(x, 16.42, z);
        strut.rotation.z = x % 10 === 0 ? 0.38 : -0.38;
        this.group.add(strut);
      }
    }
    // Longitudinal catwalk girders
    [-12, 0, 12].forEach((x) => {
      const girder = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 58), trussMat);
      girder.position.set(x, 16.6, 0);
      this.group.add(girder);
    });

    // Multi-Tier Wrap-Around Spectator Bowl (Lower Bowl + Upper Deck!)
    const lowerStandMat = createCelMaterial({ color: 0x334866, bands: 2, shadowTint: 0x1a263b });
    const upperStandMat = createCelMaterial({ color: 0x2b3c57, bands: 2, shadowTint: 0x141e30 });
    const fasciaMat = createCelMaterial({ color: 0x0284c7, bands: 2, rimStrength: 0.25 });
    const railMat = createCelMaterial({ color: 0xe2e8f0, bands: 2, rimStrength: 0.35 });

    // Left & Right 2-Deck Stands
    [-1, 1].forEach((side) => {
      // Lower Deck (5 tiers)
      for (let t = 0; t < 5; t++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.56, 34), lowerStandMat);
        step.position.set(side * (11.2 + t * 1.15), 0.3 + t * 0.56, 0);
        addInvertedHullOutline(step, { color: 0x090d16, thickness: 0.02, distanceScale: 0 });
        this.group.add(step);
      }
      // Mid-level glowing ribbon fascia separating lower & upper decks
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.85, 36), fasciaMat);
      fascia.position.set(side * 16.8, 4.1, 0);
      this.group.add(fascia);
      // Upper Balcony Deck (4 tiers!)
      for (let t = 0; t < 4; t++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.68, 36), upperStandMat);
        step.position.set(side * (17.6 + t * 1.25), 4.8 + t * 0.68, 0);
        this.group.add(step);
      }
      // Front safety rail
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 34, 8), railMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(side * 10.5, 1.25, 0);
      this.group.add(rail);
    });

    // North (Far) & South (Behind Player) End Stands (Lower + Upper Deck!)
    [-1, 1].forEach((endSide) => {
      for (let t = 0; t < 5; t++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(26, 0.6, 1.25), lowerStandMat);
        step.position.set(0, 0.8 + t * 0.6, endSide * (16.2 + t * 1.2));
        this.group.add(step);
      }
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(28, 0.85, 0.42), fasciaMat);
      fascia.position.set(0, 4.6, endSide * 22.0);
      this.group.add(fascia);
      for (let t = 0; t < 4; t++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(28, 0.72, 1.3), upperStandMat);
        step.position.set(0, 5.2 + t * 0.72, endSide * (22.9 + t * 1.25));
        this.group.add(step);
      }
    });

    // Championship Hanging Banners along Upper Fascia!
    const banners = [
      { text: '全國大賽  NATIONALS', bg: '#0284c7', fg: '#ffffff', acc: '#facc15', pos: [0, 4.6, -21.7], rotY: 0 },
      { text: '飛べ  FLY HIGH', bg: '#0f172a', fg: '#ffffff', acc: '#f97316', pos: [-16.5, 4.1, -6.5], rotY: Math.PI / 2 },
      { text: '一球入魂  ACE POINT', bg: '#f97316', fg: '#0f172a', acc: '#ffffff', pos: [-16.5, 4.1, 6.5], rotY: Math.PI / 2 },
      { text: '春高排球・決戰中央球場', bg: '#0f172a', fg: '#facc15', acc: '#38bdf8', pos: [16.5, 4.1, 0], rotY: -Math.PI / 2 },
    ];
    banners.forEach((b) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(7.2, 1.1),
        new THREE.MeshBasicMaterial({ map: createBannerTexture(b.text, b.bg, b.fg, b.acc), side: THREE.DoubleSide })
      );
      m.position.set(...b.pos);
      m.rotation.y = b.rotY;
      this.group.add(m);
    });
  }

  _buildTaraFlexFloor() {
    // Authentic Nationals Blue-Outer / Vibrant-Orange-Inner TaraFlex Professional Volleyball Mat!
    const blueOuterMat = createCelMaterial({
      map: createTaraFlexTexture('#0b6ca8'),
      bands: 2,
      shadowTint: 0x0c345a,
      highlightBoost: 1.12,
      rimStrength: 0.0,
      specStrength: 0.14,
      specThreshold: 0.93,
    });
    const outerFloor = new THREE.Mesh(new THREE.PlaneGeometry(52, 60), blueOuterMat);
    outerFloor.rotation.x = -Math.PI / 2;
    outerFloor.position.y = -0.022;
    outerFloor.receiveShadow = true;
    this.group.add(outerFloor);

    const orangeInnerMat = createCelMaterial({
      map: createTaraFlexTexture('#ea8234', 'rgba(255,244,214,0.08)', 'rgba(130,48,12,0.06)'),
      bands: 3,
      shadowTint: 0x7c3b20,
      highlightBoost: 1.14,
      rimStrength: 0.0,
      specStrength: 0.18,
      specThreshold: 0.92,
    });
    const courtSlab = new THREE.Mesh(
      new THREE.BoxGeometry(COURT.WIDTH + 0.16, 0.04, COURT.LENGTH + 0.16),
      orangeInnerMat
    );
    courtSlab.position.y = -0.02;
    courtSlab.receiveShadow = true;
    addInvertedHullOutline(courtSlab, { color: 0x090d16, thickness: 0.028, distanceScale: 0.001 });
    this.group.add(courtSlab);

    // Subtle warmer 3m attack zone TaraFlex contrast tint
    const attackZone = new THREE.Mesh(
      new THREE.PlaneGeometry(COURT.WIDTH, COURT.ATTACK_LINE * 2),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.14, depthWrite: false })
    );
    attackZone.rotation.x = -Math.PI / 2;
    attackZone.position.y = 0.003;
    this.group.add(attackZone);

    addStandardCourtLines(this.group, 0xffffff, 0.078, 0.007);
  }

  _buildCourtSideProps() {
    const barrierMat = createCelMaterial({ color: 0x0369a1, bands: 2, rimStrength: 0.25 });
    const steelMat = createCelMaterial({ color: 0xe2e8f0, bands: 2, rimStrength: 0.35 });
    const orangeAccent = createCelMaterial({ color: 0xf97316, bands: 2 });
    const blueAccent = createCelMaterial({ color: 0x0284c7, bands: 2 });
    const darkMat = createCelMaterial({ color: 0x0f172a, bands: 2 });

    // Digital LED Perimeter Ad Boards around the court
    [-9.2, 9.2].forEach((x) => {
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.88, 22), barrierMat);
      board.position.set(x, 0.44, 0);
      addInvertedHullOutline(board, { color: 0x090d16, thickness: 0.02, distanceScale: 0 });
      this.group.add(board);
    });
    [-14.6, 14.6].forEach((z) => {
      const board = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.88, 0.24), barrierMat);
      board.position.set(0, 0.44, z);
      addInvertedHullOutline(board, { color: 0x090d16, thickness: 0.02, distanceScale: 0 });
      this.group.add(board);
    });

    // Referee Elevated Stand
    const ref = new THREE.Group();
    ref.position.set(-5.7, 0, 0);
    const plat = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.72), steelMat);
    plat.position.y = 1.3;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 0.72), orangeAccent);
    guard.position.set(0.34, 1.76, 0);
    ref.add(plat, guard);
    [[-0.3, -0.3], [-0.3, 0.3], [0.3, -0.3], [0.3, 0.3]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.3, 8), steelMat);
      leg.position.set(lx, 0.65, lz);
      ref.add(leg);
    });
    this.group.add(ref);

    // Scorer's Table & Team Benches
    const table = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.78, 3.4), darkMat);
    table.position.set(7.2, 0.39, 0);
    this.group.add(table);

    [
      [4.8, orangeAccent],
      [-4.8, blueAccent],
    ].forEach(([bz, mat]) => {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 4.4), mat);
      seat.position.set(7.35, 0.23, bz);
      this.group.add(seat);
    });
  }

  _buildSuspendedJumbotron() {
    this.sb = createSharedScoreboardCanvas();
    const frameMat = createCelMaterial({ color: 0x0f172a, bands: 2, rimStrength: 0.3 });
    const cableMat = createCelMaterial({ color: 0x94a3b8, bands: 2 });
    const screenMat = new THREE.MeshBasicMaterial({ map: this.sb.tex });

    // 1. Giant 4-Sided Suspended Center-Court LED Jumbotron hanging from the steel trusses!
    const jumbo = new THREE.Group();
    jumbo.position.set(0, 12.6, 0);
    const core = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.5, 6.8), frameMat);
    addInvertedHullOutline(core, { color: 0x05080f, thickness: 0.04, distanceScale: 0 });
    jumbo.add(core);

    // 4 Glowing LED Faces + Gold Top Accent Ring
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(7.05, 0.16, 7.05),
      new THREE.MeshBasicMaterial({ color: 0xf97316 })
    );
    trim.position.y = -1.28;
    jumbo.add(trim);

    [
      { pos: [0, 0, 3.44], rotY: 0 },
      { pos: [0, 0, -3.44], rotY: Math.PI },
      { pos: [3.44, 0, 0], rotY: Math.PI / 2 },
      { pos: [-3.44, 0, 0], rotY: -Math.PI / 2 },
    ].forEach((f) => {
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(6.3, 2.05), screenMat);
      scr.position.set(...f.pos);
      scr.rotation.y = f.rotY;
      jumbo.add(scr);
    });

    // Steel suspension cables up to ceiling trusses
    [[-2.8, -2.8], [2.8, -2.8], [-2.8, 2.8], [2.8, 2.8]].forEach(([cx, cz]) => {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.6, 6), cableMat);
      cable.position.set(cx, 3.4, cz);
      jumbo.add(cable);
    });
    this.group.add(jumbo);

    // 2. Far-Wall Broadcast Scoreboard + Scorer Table Mini-Board
    const wallFrame = new THREE.Mesh(new THREE.BoxGeometry(9.4, 2.9, 0.36), frameMat);
    wallFrame.position.set(0, 9.8, -29.2);
    const wallScreen = new THREE.Mesh(new THREE.PlaneGeometry(8.9, 2.55), screenMat);
    wallScreen.position.set(0, 9.8, -29.0);
    this.group.add(wallFrame, wallScreen);

    this.updateScoreboard3D(0, 0, 'NATIONALS 3v3', 0, 0);
  }

  _buildArenaCrowd() {
    // Nationals Championship Arena Official Tournament Setup:
    // - ZERO spectators on the playing court apron! Court perimeter holds ONLY official match staff:
    //   主審 (Referee Stand), 副審 (Opposite Net Pole), 三席坐姿紀錄台裁判 (Scorer's Table), & 4 Corner 司線員!
    this.officials = createMatchOfficialsSystem(this.group, {
      mainRef: true,
      secondRef: true,
      lineJudges: true,
      scorerTable: true,
      mainRefSide: -1,
      refStandHeight: 1.34,
      buildRefStand: false,
      buildTableProp: false,
    });

    // Spectators sit strictly up in the elevated multi-tier stadium bleacher decks (denser closer to front, sparser back!)
    this.crowd = createCrowdController(
      this.group,
      [0xf97316, 0x0284c7, 0xfacc15, 0x1e293b, 0xe11d48, 0xf8fafc, 0x10b981, 0x4f46e5, 0x64748b],
      0xffe4a8
    );

    // 1. Left & Right Lower Bleacher Deck (Front rows packed ~92% tapering organically to ~58% in back!)
    [-1, 1].forEach((side) => {
      for (let t = 0; t < 5; t++) {
        const x = side * (11.2 + t * 1.15);
        const y = 0.58 + t * 0.56;
        const rowFill = 0.92 - t * 0.08;
        let z = -14.8 + Math.random() * 0.6;
        while (z <= 14.8) {
          if (Math.random() <= rowFill) {
            const posture = t === 0 ? 'seated' : t === 1 && Math.random() < 0.38 ? 'standing' : Math.random() < 0.16 ? 'standing' : 'seated';
            this.crowd.spawn(
              x + (Math.random() - 0.5) * 0.24,
              y,
              z + (Math.random() - 0.5) * 0.32,
              side === -1 ? Math.PI / 2 : -Math.PI / 2,
              0.44 - t * 0.04,
              posture
            );
          }
          z += 1.05 + Math.random() * 0.72;
        }
      }
      // Upper Deck (More scattered further back: 68% -> 56% -> 42%!)
      for (let t = 0; t < 3; t++) {
        const x = side * (17.6 + t * 1.25);
        const y = 5.15 + t * 0.68;
        const rowFill = 0.68 - t * 0.13;
        let z = -15.5 + Math.random() * 0.8;
        while (z <= 15.5) {
          if (Math.random() <= rowFill) {
            this.crowd.spawn(
              x + (Math.random() - 0.5) * 0.28,
              y,
              z + (Math.random() - 0.5) * 0.42,
              side === -1 ? Math.PI / 2 : -Math.PI / 2,
              0.30,
              Math.random() < 0.20 ? 'standing' : 'seated'
            );
          }
          z += 1.45 + Math.random() * 0.95;
        }
      }
    });

    // 3. North & South End Decks (Dense front -> sparser back!)
    [-1, 1].forEach((endSide) => {
      const faceYaw = endSide < 0 ? 0 : Math.PI;
      for (let t = 0; t < 4; t++) {
        const z = endSide * (16.2 + t * 1.2);
        const y = 1.1 + t * 0.6;
        const rowFill = 0.88 - t * 0.11;
        let x = -11.5 + Math.random() * 0.6;
        while (x <= 11.5) {
          if (Math.random() <= rowFill) {
            const posture = t === 0 ? 'seated' : t === 1 && Math.random() < 0.34 ? 'standing' : 'seated';
            this.crowd.spawn(x + (Math.random() - 0.5) * 0.35, y, z + (Math.random() - 0.5) * 0.24, faceYaw, 0.38, posture);
          }
          x += 1.12 + Math.random() * 0.78;
        }
      }
    });
  }

  updateScoreboard3D(pScore, oScore, label = 'NATIONALS 3v3', pSets = 0, oSets = 0) {
    this.sb.draw(pScore, oScore, label, pSets, oSets, '#f97316');
  }

  triggerNetWobble(impactPos = null) {
    this.net.trigger(impactPos);
  }

  triggerCrowdCheer(intensity = 1.0, triggerWave = false) {
    this.crowd.triggerCheer(intensity, triggerWave);
    if (this.officials) {
      this.officials.triggerSignal(triggerWave ? 1 : -1);
    }
  }

  update(dt) {
    this.elapsed += dt;
    this.net.update(dt);
    this.crowd.update(dt, this.elapsed);
    if (this.officials) {
      this.officials.update(dt, this.elapsed);
    }
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
