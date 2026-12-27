import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createAtmosphericHillsRing,
  createBroadleafTree,
  createCrowdController,
  createRicePaddyTexture,
  createSharedScoreboardCanvas,
  createSkyShaderDome,
  createTaiwanTownhouse,
  createWindIndicator,
  getLushLawnTexture,
} from './VenueCommon.js';

/**
 * Venue #4 (Semi-Indoor): WindRainCourt (④ 校園風雨球場 — 依台灣經典黃鋼斜柱綠護墊風雨球場實景打造)
 * - Slanted golden-ochre steel H-columns angling outward toward the eaves, each wrapped at the base
 *   with a chunky leaf-green cylindrical safety foam pad (Photo #4)!
 * - Wide pitched corrugated steel canopy with exposed dark purlins & curved yellow steel rafters
 *   (covers x in [-12.8, +12.8], z in [-17.4, +17.4], clear height >= 9.6m — ZERO rain/snow inside!)
 * - Authentic sky-blue outer acrylic apron + sage-green playing court + adjacent sunlit outdoor apron,
 *   lush campus trees, Taiwanese school annex / green corrugated building, neighborhood houses & gentle rolling hills!
 */

function createAcrylicCourtTexture(baseHex, repX = 4, repY = 8) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 480; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(15,23,42,0.05)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 3, 3 + Math.random() * 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Corrugated Steel Roof Underside Texture (blue-gray ribbed steel sheeting with dark structural purlins — Photo #4!)
 */
function createCorrugatedCanopyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#8b9ba8';
  ctx.fillRect(0, 0, 512, 512);

  // Fine corrugated sheet ribs running across the roof slope
  for (let x = 0; x < 512; x += 8) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x, 0, 3, 512);
    ctx.fillStyle = 'rgba(22, 32, 46, 0.18)';
    ctx.fillRect(x + 5, 0, 3, 512);
  }
  // Darker horizontal C-channel purlins spaced cleanly along the roof length (matching Photo #4!)
  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = '#26323f';
    ctx.fillRect(0, y, 512, 10);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.fillRect(0, y + 10, 512, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export class WindRainCourt {
  constructor(scene) {
    this.id = 'wind_rain_court';
    this.displayName = '校園風雨球場';
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.elapsed = 0;
    this.floodlightCones = [];
    this.floodlightLamps = [];
    this.lightFixturePositions = [];

    this._buildSkyAndLighting();
    this._buildSlantedYellowSteelCanopy();
    this._buildCourtAndAdjacentApron();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0xe2e8f0, padColor: 0x0ea5e9, tapeColor: 0xffffff });
    this.windIndicator = createWindIndicator(this.group, 6.2, -3.5);
    this._buildTaiwanCampusSurroundingsAndHills();
    this._buildScoreboard();
    this._buildCampusStudents();
  }

  _buildSkyAndLighting() {
    this.scene.background = new THREE.Color(0x5da4e8);
    this.scene.fog = new THREE.Fog(0xbad9f5, 58, 168);

    const skyDome = createSkyShaderDome({
      radius: 160,
      zenithColor: 0x1d4ed8,
      midColor: 0x5aa2ea,
      horizonColor: 0xe2f2fe,
      sunColor: 0xfffef0,
      sunGlowColor: 0xfde68a,
      sunDirection: new THREE.Vector3(-0.52, 0.56, -0.64),
      sunSize: 0.028,
      sunIntensity: 0.92,
      showSun: true,
    });
    this.skyDomeMesh = skyDome.mesh;
    this.skyUniforms = skyDome.uniforms;
    this.skyFlareSprite = skyDome.flareSprite;
    this.group.add(skyDome.mesh);

    const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x3b483d, 1.06);
    this.group.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7df, 2.08);
    sun.position.set(-18, 19, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 62;
    sun.shadow.camera.left = -20;
    sun.shadow.camera.right = 20;
    sun.shadow.camera.top = 22;
    sun.shadow.camera.bottom = -22;
    sun.shadow.bias = -0.0005;
    this.group.add(sun);

    const fill = new THREE.DirectionalLight(0xbae6fd, 0.58);
    fill.position.set(16, 10, -14);
    this.group.add(fill);
  }

  /**
   * Photo #4 Reference: Iconic Taiwanese Wind-Rain Court Structure!
   * - Outward-slanted mustard-yellow steel H-columns + chunky leaf-green foam base pads
   * - Wide pitched corrugated steel roof canopy (x in [-12.8, +12.8], z in [-17.4, +17.4], clear >= 9.6m)
   *   completely blocking rain & snow from entering the court!
   */
  _buildSlantedYellowSteelCanopy() {
    const yellowSteelMat = createCelMaterial({
      color: 0xd99018,
      bands: 2,
      shadowTint: 0x854d0e,
      rimStrength: 0.24,
    });
    const greenPadMat = createCelMaterial({
      color: 0x528e34,
      bands: 2,
      shadowTint: 0x2a4f19,
      rimStrength: 0.16,
    });
    const roofTopMat = new THREE.MeshStandardMaterial({
      color: 0x6f8596,
      roughness: 0.72,
      metalness: 0.22,
    });
    const roofUnderMat = new THREE.MeshStandardMaterial({
      map: createCorrugatedCanopyTexture(),
      roughness: 0.78,
      metalness: 0.18,
      side: THREE.DoubleSide,
    });
    const fasciaMat = createCelMaterial({ color: 0x9aa89b, bands: 2, shadowTint: 0x4b5563 });
    const darkSteelMat = createCelMaterial({ color: 0x334155, bands: 2 });

    const baseColX = 10.6; // Column base X
    const topColX = 11.75; // Slanted outward at roof eave! (matches Photo #4!)
    const eaveY = 9.65;
    const ridgeY = 11.55;
    const roofHalfW = 12.85; // Generous roof overhang shedding rain cleanly outside!
    const roofLen = 34.8;    // z in [-17.4, +17.4]
    const colZList = [-15.2, -9.1, -3.0, 3.0, 9.1, 15.2];

    // 1. Slanted Golden-Yellow Steel Columns + Thick Green Cylindrical Foam Base Pads (Photo #4!)
    const colLen = Math.hypot(topColX - baseColX, eaveY);
    const slantAng = Math.atan2(topColX - baseColX, eaveY);

    [-1, 1].forEach((side) => {
      colZList.forEach((z) => {
        // Slanted H-beam column (raised cleanly above y >= 0.02 so base cap never Z-fights the floor!)
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, colLen - 0.04, 0.36), yellowSteelMat);
        col.position.set(side * (baseColX + topColX) * 0.5, eaveY * 0.5 + 0.02, z);
        col.rotation.z = side * -slantAng;
        col.castShadow = true;
        addInvertedHullOutline(col, { color: 0x1e293b, thickness: 0.016, distanceScale: 0 });
        this.group.add(col);

        // Chunky Leaf-Green Cylindrical Foam Safety Pad wrapping bottom 2.25m of every slanted column!
        const padH = 2.26;
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, padH, 14), greenPadMat);
        pad.position.set(side * (baseColX + (padH * 0.5 / eaveY) * (topColX - baseColX)), padH * 0.5 + 0.025, z);
        pad.rotation.z = side * -slantAng;
        pad.castShadow = true;
        this.group.add(pad);
      });

      // Longitudinal yellow steel eave girder & mid-height tie-bars between corner columns (Photo #4!)
      const eaveBeam = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, roofLen - 0.8), yellowSteelMat);
      eaveBeam.position.set(side * topColX, eaveY - 0.1, 0);
      this.group.add(eaveBeam);

      [-12.15, 12.15].forEach((tz) => {
        const tieX = side * (baseColX + (5.2 / eaveY) * (topColX - baseColX));
        const tieBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 6.1), yellowSteelMat);
        tieBar.position.set(tieX, 5.2, tz);
        this.group.add(tieBar);
      });
    });

    // 2. Curved Yellow Transverse Steel Roof Rafters & Knee Braces at Every Column Bay (Photo #4!)
    const segs = 10;
    const lampMat = new THREE.MeshBasicMaterial({ color: 0x64748b });
    colZList.forEach((z, bayIdx) => {
      for (let i = 0; i < segs; i++) {
        const f0 = i / segs;
        const f1 = (i + 1) / segs;
        const x0 = THREE.MathUtils.lerp(-topColX, topColX, f0);
        const x1 = THREE.MathUtils.lerp(-topColX, topColX, f1);
        // Gentle shallow gabled-arch profile matching Photo #4!
        const y0 = eaveY + Math.sin(f0 * Math.PI) * (ridgeY - eaveY) - 0.18;
        const y1 = eaveY + Math.sin(f1 * Math.PI) * (ridgeY - eaveY) - 0.18;
        const segLen = Math.hypot(x1 - x0, y1 - y0) + 0.04;
        const rafter = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.34, 0.24), yellowSteelMat);
        rafter.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, z);
        rafter.rotation.z = Math.atan2(y1 - y0, x1 - x0);
        this.group.add(rafter);
      }

      // Diagonal yellow knee haunches under eaves
      [-1, 1].forEach((side) => {
        const knee = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 0.2), yellowSteelMat);
        knee.position.set(side * (topColX - 0.9), eaveY - 0.72, z);
        knee.rotation.z = side * 0.62;
        this.group.add(knee);
      });

      // Overhead LED Canopy Floodlights mounted on inner bays (for Random Lighting & Night 🌙 月亮!)
      if (bayIdx >= 1 && bayIdx <= 4) {
        [-4.6, 4.6].forEach((lx) => {
          const ly = ridgeY - 0.58;
          this.lightFixturePositions.push(new THREE.Vector3(lx, ly, z));
          const housing = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 0.48), darkSteelMat);
          housing.position.set(lx, ly + 0.12, z);
          const lens = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.36), lampMat.clone());
          lens.rotation.x = Math.PI / 2;
          lens.position.set(lx, ly, z);
          this.group.add(housing, lens);
          this.floodlightLamps.push(lens);

          const cone = new THREE.Mesh(
            new THREE.ConeGeometry(4.4, 9.8, 12, 1, true),
            new THREE.MeshBasicMaterial({
              color: 0xfef9c3,
              transparent: true,
              opacity: 0.08,
              side: THREE.DoubleSide,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          cone.position.set(lx, ly - 4.9, z);
          cone.visible = false;
          this.group.add(cone);
          this.floodlightCones.push(cone);
        });
      }
    });

    // 3. Solid Pitched Corrugated Steel Roof Canopy Deck (two broad slopes meeting cleanly at center ridge!)
    const slopeRun = roofHalfW;
    const slopeRise = ridgeY - eaveY + 0.35;
    const slopeLen = Math.hypot(slopeRun, slopeRise) + 0.18;
    const slopeAng = Math.atan2(slopeRise, slopeRun);

    [-1, 1].forEach((side) => {
      // Underside corrugated steel soffit with dark purlins (separated by 10cm from topPanel — ZERO roof Z-fighting!)
      const underPanel = new THREE.Mesh(new THREE.PlaneGeometry(slopeLen, roofLen), roofUnderMat);
      underPanel.position.set(side * slopeRun * 0.5, (eaveY + ridgeY) * 0.5 + 0.12, 0);
      underPanel.rotation.order = 'YXZ';
      underPanel.rotation.x = Math.PI / 2;
      underPanel.rotation.y = side * slopeAng;
      this.group.add(underPanel);

      // Top weatherproof metal roof cladding (bottom face at +0.22, clean 10cm gap above underPanel!)
      const topPanel = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.14, roofLen), roofTopMat);
      topPanel.position.set(side * slopeRun * 0.5, (eaveY + ridgeY) * 0.5 + 0.29, 0);
      topPanel.rotation.z = side * -slopeAng;
      topPanel.castShadow = true;
      topPanel.receiveShadow = true;
      this.group.add(topPanel);

      // Clean metal roof edge fascia trim (Photo #4 pale sage-gray roof fascia!)
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.58, roofLen + 0.3), fasciaMat);
      fascia.position.set(side * (roofHalfW + 0.08), eaveY + 0.04, 0);
      this.group.add(fascia);
    });

    // Center ridge cap
    const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, roofLen + 0.3), fasciaMat);
    ridgeCap.position.set(0, ridgeY + 0.42, 0);
    this.group.add(ridgeCap);
  }

  _buildCourtAndAdjacentApron() {
    // Strictly separated Y-layers (ZERO coplanar Z-Fighting!):
    //   1. Outer Ground (Campus Lawn)  : y = 0.000
    //   2. Adjacent Outdoor Court Top  : y = 0.012
    //   3. Sheltered Blue Apron Top    : y = 0.018
    //   4. Main Court Playing Floor Top: y = 0.030
    //   5. White Court Lines           : y = 0.045 (with polygonOffset -1/-1!)
    const grassMat = new THREE.MeshLambertMaterial({ map: getLushLawnTexture(26, 26) });
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), grassMat);
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = 0.0;
    this.group.add(grass);

    // Adjacent sunlit outdoor green acrylic multi-sport court right beside the shelter (Photo #4 foreground!)
    const outerOutdoorCourtMat = new THREE.MeshStandardMaterial({
      map: createAcrylicCourtTexture('#54875e', 4, 7),
      roughness: 0.85,
      metalness: 0.02,
    });
    const sideOutdoorCourt = new THREE.Mesh(new THREE.BoxGeometry(15.0, 0.012, 30.0), outerOutdoorCourtMat);
    sideOutdoorCourt.position.set(-21.2, 0.006, 0);
    sideOutdoorCourt.receiveShadow = true;
    this.group.add(sideOutdoorCourt);

    // Sheltered Wind-Rain Court Slab: Sky-Blue Outer Apron (#4789b5, top = 0.018) + Vivid Sage-Green Inner Court (#4d8559, top = 0.030)
    const outerMat = new THREE.MeshStandardMaterial({
      map: createAcrylicCourtTexture('#4789b5', 5, 8),
      roughness: 0.84,
      metalness: 0.02,
    });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(24.0, 0.018, 33.4), outerMat);
    pad.position.y = 0.009;
    pad.receiveShadow = true;
    this.group.add(pad);

    const innerMat = new THREE.MeshStandardMaterial({
      map: createAcrylicCourtTexture('#4d8559', 4, 7),
      roughness: 0.83,
      metalness: 0.02,
    });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(COURT.WIDTH + 0.16, 0.012, COURT.LENGTH + 0.16), innerMat);
    slab.position.y = 0.024; // Bottom at 0.018, top cleanly at y = 0.030!
    slab.receiveShadow = true;
    this.group.add(slab);

    addStandardCourtLines(this.group, 0xffffff, 0.075, 0.045);
  }

  /**
   * Authentic Taiwanese Neighborhood Backdrop (Photo #1 & #2 Modern Townhouses 透天別墅 + Photo #4 Campus Trees!)
   * - Style A (Photo #1): 3F warm beige limestone townhouse with dark charcoal entry portal, wood window recesses & glass balcony
   * - Style B (Photo #2): 2–3F light gray gable-roof townhouse with wood-slatted carport, parked SUV & 2F black-iron terrace!
   * - Soft atmospheric-perspective rolling hills (丘陵) in the distance (ZERO black/red vertex artifacts!).
   */
  _buildTaiwanCampusSurroundingsAndHills() {
    // Place Modern Taiwanese Townhouses (透天別墅) framing the Wind-Rain Court neighborhood!
    const townhousePlacements = [
      { kind: 'A', x: -16.5, z: -34.5, rotY: 0.14, scale: 1.0 },
      { kind: 'B', x: 10.5, z: -36.0, rotY: -0.12, scale: 1.02 },
      { kind: 'A', x: 31.5, z: -8.0, rotY: -Math.PI * 0.5, scale: 0.96 },
      { kind: 'B', x: 32.0, z: 16.5, rotY: -Math.PI * 0.52, scale: 0.98 },
      { kind: 'B', x: -35.5, z: -10.0, rotY: Math.PI * 0.48, scale: 0.96 },
      { kind: 'A', x: -33.0, z: 18.0, rotY: Math.PI * 0.55, scale: 0.95 },
      { kind: 'A', x: 12.0, z: 36.5, rotY: Math.PI - 0.15, scale: 0.98 },
      { kind: 'B', x: -14.0, z: 37.0, rotY: Math.PI + 0.12, scale: 0.98 },
    ];
    townhousePlacements.forEach((p) => {
      const h = createTaiwanTownhouse(p.kind, p.scale);
      h.position.set(p.x, 0, p.z);
      h.rotation.y = p.rotY;
      this.group.add(h);
    });

    // Rural Countryside Rice Paddy Fields tucked neatly BEHIND the Townhouses!
    const greenFieldMat = new THREE.MeshStandardMaterial({
      map: createRicePaddyTexture(false),
      roughness: 0.92,
      metalness: 0.0,
    });
    const goldFieldMat = new THREE.MeshStandardMaterial({
      map: createRicePaddyTexture(true),
      roughness: 0.92,
      metalness: 0.0,
    });
    const dikeMat = new THREE.MeshStandardMaterial({ color: 0x7a7359, roughness: 0.94 });
    [
      { x: -18, z: -50, w: 28, d: 15, gold: false },
      { x: 15, z: -51, w: 28, d: 15, gold: true },
      { x: 47, z: -14, w: 16, d: 24, gold: false },
      { x: 48, z: 16, w: 16, d: 24, gold: true },
      { x: -50, z: -12, w: 16, d: 24, gold: true },
      { x: -49, z: 18, w: 16, d: 24, gold: false },
      { x: -14, z: 51, w: 26, d: 14, gold: false },
      { x: 16, z: 50, w: 26, d: 14, gold: true },
    ].forEach((f) => {
      const plot = new THREE.Mesh(new THREE.BoxGeometry(f.w, 0.30, f.d), f.gold ? goldFieldMat : greenFieldMat);
      plot.position.set(f.x, 0.11, f.z);
      plot.receiveShadow = true;
      const dike = new THREE.Mesh(new THREE.BoxGeometry(f.w + 0.8, 0.22, 0.55), dikeMat);
      dike.position.set(f.x, 0.07, f.z - f.d * 0.5 - 0.28);
      this.group.add(plot, dike);
    });

    // Lush Taiwanese Campus Broadleaf Trees framing the shelter & townhouses
    [
      [-16.5, -20.5, 1.22],
      [-18.0, -7.5, 1.15],
      [-17.2, 16.5, 1.26],
      [-26.5, -23.0, 1.20],
      [-4.0, -24.5, 1.18],
      [16.8, -19.5, 1.26],
      [18.0, 11.5, 1.18],
      [19.2, 23.0, 1.12],
      [-8.5, 24.5, 1.18],
      [6.5, 25.0, 1.20],
    ].forEach(([tx, tz, sc]) => {
      const t = createBroadleafTree(sc, { isNight: false });
      t.position.set(tx, 0, tz);
      t.rotation.y = Math.random() * Math.PI * 2;
      this.group.add(t);
    });

    // Soft Atmospheric Perspective Rolling Hills on the Far Horizon (ZERO black/red blotches!)
    const hills = createAtmosphericHillsRing({
      innerRadius: 58,
      outerRadius: 132,
      baseHeight: 9.2,
      northBoost: 4.5,
      footColor: 0x6c8a6c,
      midColor: 0x6b8598,
      peakColor: 0x8299ae,
      hazeEmissive: 0x263445,
      hazeEmissiveIntensity: 0.24,
      phaseOffset: 0.4,
    });
    this.group.add(hills);
  }

  _buildScoreboard() {
    this.sb = createSharedScoreboardCanvas();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 1.6, 0.22),
      createCelMaterial({ color: 0x0f172a, bands: 2 })
    );
    frame.position.set(0, 7.6, -15.4);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.36), new THREE.MeshBasicMaterial({ map: this.sb.tex }));
    screen.position.set(0, 7.6, -15.26);
    this.group.add(frame, screen);
    this.updateScoreboard3D(0, 0, 'WIND-RAIN COURT', 0, 0);
  }

  _buildCampusStudents() {
    this.crowd = createCrowdController(this.group, [0x0ea5e9, 0xf97316, 0xfacc15, 0x334155, 0x10b981, 0xf8fafc], 0xffe4a8);
    [-1, 1].forEach((side) => {
      this.crowd.spawnOrganicGallery({
        axis: 'z',
        range: [-9.5, 9.5],
        frontCoord: side * 8.2,
        outwardSign: side,
        faceYaw: side === -1 ? Math.PI / 2 : -Math.PI / 2,
        baseY: 0,
        rows: 3,
        rowSpacing: 1.02,
        rowDensities: [0.80, 0.52, 0.26],
        rowBaseSteps: [0.98, 1.22, 1.55],
        stickProb: 0.16,
        rowPostures: ['seated', 'standing', 'standing'],
      });
    });
  }

  updateScoreboard3D(pScore, oScore, label = 'WIND-RAIN COURT', pSets = 0, oSets = 0) {
    this.sb.draw(pScore, oScore, label, pSets, oSets, '#38bdf8');
  }

  triggerNetWobble(impactPos = null) {
    this.net.trigger(impactPos);
  }

  triggerCrowdCheer(intensity = 1.0, triggerWave = false) {
    this.crowd.triggerCheer(intensity, triggerWave);
  }

  update(dt, env = null) {
    this.elapsed += dt;
    this.net.update(dt);
    this.crowd.update(dt, this.elapsed);
    this.windIndicator.update(this.elapsed, env?.windVec);
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
