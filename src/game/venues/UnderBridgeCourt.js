import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createBroadleafTree,
  createChainLinkTexture,
  createCrowdController,
  createSharedScoreboardCanvas,
  createSkyShaderDome,
  createWindIndicator,
} from './VenueCommon.js';

/**
 * Venue #13 (Semi-Indoor): UnderBridgeCourt (高速公路高架橋下排球場 — 依實景高架橋下球場照片重製)
 * - Infinitely stretching elevated concrete expressway viaduct (520m span vanishing seamlessly into horizon haze!)
 *   with twin box-girder decks, dark steel underside maintenance/drainage grates (Photo #1),
 *   and repeating massive twin cylindrical concrete piers + flared hammerhead caps every 32m!
 * - Asphalt city roads (柏油路) running parallel along BOTH sides right outside the tall chain-link fences (Photo #2),
 *   complete with dashed lane markings, concrete sidewalks, curbs, streetlamps, trees & parked scooters/cars!
 * - Taiwanese urban apartment towers & residential houses (住宅大樓與透天民宅) lining both sides & rising behind
 *   the highway corridor, backed by distant misty mountain ridges (Photo #1 & Photo #2)!
 * - Full semi-indoor shelter (x in [-15.4, +15.4], clear height 11.4m): dry court during rain/snow,
 *   attenuated breeze underneath, and warm under-bridge + roadside night lighting on 🌙 月亮 mode!
 */

function createWeatheredConcreteTexture(baseHex = '#94989d', addSeams = true) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 1600; i++) {
    const shade = i % 2 === 0 ? 'rgba(255,255,255,0.048)' : 'rgba(20,24,30,0.075)';
    ctx.fillStyle = shade;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 4 + Math.random() * 14, 3 + Math.random() * 10);
  }
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = 'rgba(26, 32, 38, 0.06)';
    ctx.fillRect(Math.random() * 512, Math.random() * 256, 2 + Math.random() * 5, 60 + Math.random() * 170);
  }
  if (addSeams) {
    ctx.strokeStyle = 'rgba(28, 34, 42, 0.16)';
    ctx.lineWidth = 2;
    for (let y = 0; y <= 512; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    for (let x = 0; x <= 512; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Underside Dark Steel Maintenance / Drainage Grate Texture (matches Photo #1 viaduct lattice gaps!)
 */
function createBridgeGrateTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#182428';
  ctx.fillRect(0, 0, 256, 512);

  // Dark olive-steel truss grid cells
  ctx.strokeStyle = '#3c524d';
  ctx.lineWidth = 6;
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  ctx.lineWidth = 5;
  for (let y = 0; y <= 512; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  // Subtle sky-glint slots between ribs
  ctx.fillStyle = 'rgba(148, 180, 192, 0.14)';
  for (let y = 6; y < 512; y += 32) {
    for (let x = 8; x < 256; x += 64) {
      ctx.fillRect(x, y, 48, 14);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 34);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Realistic Taiwanese Urban Asphalt Road Texture (柏油路 — aggregate grain + white edge & dashed lane markings!)
 */
function createAsphaltRoadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Weathered dark charcoal asphalt base
  ctx.fillStyle = '#373c44';
  ctx.fillRect(0, 0, 512, 512);

  // Fine stone aggregate speckle
  for (let i = 0; i < 4200; i++) {
    const lum = Math.random() < 0.5 ? 255 : 15;
    const alpha = 0.03 + Math.random() * 0.06;
    ctx.fillStyle = `rgba(${lum},${lum},${lum},${alpha})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 3, 2 + Math.random() * 3);
  }

  // Subtle longitudinal tire wear bands in both lanes
  ctx.fillStyle = 'rgba(20, 24, 30, 0.16)';
  ctx.fillRect(92, 0, 56, 512);
  ctx.fillRect(172, 0, 56, 512);
  ctx.fillRect(284, 0, 56, 512);
  ctx.fillRect(364, 0, 56, 512);

  // Subtle curb red/white shoulder stripe + crisp solid outer white shoulder lines
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(6, 0, 8, 512);
  ctx.fillRect(498, 0, 8, 512);

  ctx.fillStyle = 'rgba(241, 245, 249, 0.86)';
  ctx.fillRect(26, 0, 9, 512);
  ctx.fillRect(477, 0, 9, 512);

  // Dashed white lane divider down center (2-lane urban frontage road!)
  ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
  for (let y = 18; y < 512; y += 128) {
    ctx.fillRect(251, y, 10, 66);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 26);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Procedural Taiwanese Residential Apartment / High-Rise Facade Texture (Photo #2 style!)
 */
function createApartmentFacadeTexture(wallHex = '#d6d3cd', trimHex = '#94a3b8', cols = 6, rows = 12, nightGlow = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle ceramic wall tile grid lines
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.08)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 512; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  const cellW = 512 / cols;
  const cellH = 512 / rows;

  for (let r = 0; r < rows; r++) {
    // Horizontal balcony slab band
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, r * cellH + cellH - 5, 512, 5);

    for (let c = 0; c < cols; c++) {
      const wx = c * cellW + cellW * 0.16;
      const wy = r * cellH + cellH * 0.2;
      const ww = cellW * 0.68;
      const wh = cellH * 0.56;

      // Recessed window frame
      ctx.fillStyle = '#334155';
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

      // Window glass (daytime sky reflection vs warm lit apartment rooms at night!)
      const isLit = nightGlow && ((r * 7 + c * 13) % 5 === 0 || (r * 3 + c * 5) % 7 === 0);
      if (isLit) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#fde68a' : '#fed7aa';
      } else {
        ctx.fillStyle = nightGlow ? '#1e293b' : '#4b647d';
      }
      ctx.fillRect(wx, wy, ww, wh);

      // Window mullion & subtle reflection highlight
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(wx + 2, wy + 2, ww * 0.35, wh * 0.3);
      ctx.fillStyle = '#334155';
      ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);

      // Balcony railing bar
      ctx.fillStyle = 'rgba(51, 65, 85, 0.55)';
      ctx.fillRect(wx - 3, wy + wh - 6, ww + 6, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createAcrylicSportTexture(baseHex, repeatX = 4, repeatY = 7) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 720; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(12,18,28,0.05)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 4, 3 + Math.random() * 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createPierMuralTexture(variant = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 128);
  if (variant === 0) {
    g.addColorStop(0, '#0ea5e9');
    g.addColorStop(0.6, '#38bdf8');
    g.addColorStop(1, '#22c55e');
  } else {
    g.addColorStop(0, '#f97316');
    g.addColorStop(0.55, '#fbbf24');
    g.addColorStop(1, '#0284c7');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 246, 118);

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.arc(62, 64, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(62, 64, 28, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px "Segoe UI", sans-serif';
  ctx.fillText(variant === 0 ? 'HIGHWAY PARK' : 'UNDER BRIDGE', 100, 58);
  ctx.font = '700 15px "Segoe UI", sans-serif';
  ctx.fillText('STREET VOLLEYBALL', 100, 84);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class UnderBridgeCourt {
  constructor(scene) {
    this.id = 'under_bridge';
    this.displayName = '高架橋下排球場';
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.elapsed = 0;
    this.floodlightCones = [];
    this.floodlightLamps = [];
    this.lightFixturePositions = [];
    this.streetLampBulbs = [];
    this.buildingPairs = []; // { mesh, dayMat, nightMat }
    this._lastNightState = false;

    this._buildSkyAndLighting();
    this._buildCourtAndAsphaltRoads();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0x0284c7, padColor: 0xf97316, tapeColor: 0xffffff });
    this.windIndicator = createWindIndicator(this.group, 6.2, -3.5);
    this._buildInfiniteHighwayViaduct();
    this._buildUrbanBuildingsAndHorizon();
    this._buildFencesRoadsideAndProps();
    this._buildScoreboard();
    this._buildStreetCrowd();
  }

  _buildSkyAndLighting() {
    this.scene.background = new THREE.Color(0x60a5fa);
    // Smooth horizon fog swallows the far ends of the 520m highway & asphalt roads so they stretch infinitely!
    this.scene.fog = new THREE.Fog(0xd4e7f7, 68, 255);

    const skyDome = createSkyShaderDome({
      radius: 290,
      zenithColor: 0x1d4ed8,
      midColor: 0x60a5fa,
      horizonColor: 0xe8f4fd,
      sunColor: 0xfffef0,
      sunGlowColor: 0xfde68a,
      sunDirection: new THREE.Vector3(-0.62, 0.42, -0.66),
      sunSize: 0.030,
      sunGlowPower: 7.5,
      sunIntensity: 0.96,
      showSun: true,
    });
    this.skyDomeMesh = skyDome.mesh;
    this.skyUniforms = skyDome.uniforms;
    this.skyFlareSprite = skyDome.flareSprite;
    this.group.add(skyDome.mesh);

    const hemi = new THREE.HemisphereLight(0xeef6ff, 0x3b444f, 0.94);
    this.group.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff5db, 2.25);
    sun.position.set(-24, 15, -14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 74;
    sun.shadow.camera.left = -24;
    sun.shadow.camera.right = 24;
    sun.shadow.camera.top = 26;
    sun.shadow.camera.bottom = -26;
    sun.shadow.bias = -0.0005;
    this.group.add(sun);
  }

  /**
   * Under-Bridge Green/Blue Sports Court + Parallel Urban Asphalt Roads (柏油路) & Concrete Sidewalks
   * stretching 500m seamlessly along BOTH sides of the viaduct!
   */
  _buildCourtAndAsphaltRoads() {
    const concreteTex = createWeatheredConcreteTexture('#8f959c', true);
    concreteTex.repeat.set(28, 60);

    // Strictly separated Y-layers (ZERO coplanar Z-Fighting!):
    //   1. Outer City Base Ground      : y = 0.000
    //   2. Parallel Asphalt City Roads : y = 0.008 (x outside ±17.4, zero overlap with corridor)
    //   3. Under-Bridge Corridor Top   : y = 0.012 (x in [-14.2, +14.2])
    //   4. Inner Sage Apron Top        : y = 0.020
    //   5. Main Court Playing Floor Top: y = 0.030
    //   6. White Court Lines           : y = 0.045 (with polygonOffset -1/-1!)
    const groundMat = new THREE.MeshStandardMaterial({
      map: concreteTex,
      roughness: 0.9,
      metalness: 0.02,
    });
    const baseGround = new THREE.Mesh(new THREE.PlaneGeometry(520, 560), groundMat);
    baseGround.rotation.x = -Math.PI / 2;
    baseGround.position.set(0, 0.0, 0);
    baseGround.receiveShadow = true;
    this.group.add(baseGround);

    // Continuous Under-Bridge Concrete & Green Sports Corridor running far beneath the infinite highway (Photo #1!)
    const corridorMat = new THREE.MeshStandardMaterial({
      map: createAcrylicSportTexture('#4f735c', 6, 48),
      roughness: 0.86,
      metalness: 0.02,
    });
    corridorMat.userData.shelteredUnderBridge = true;
    const corridorSlab = new THREE.Mesh(new THREE.BoxGeometry(28.4, 0.012, 520), corridorMat);
    corridorSlab.position.set(0, 0.006, 0);
    corridorSlab.receiveShadow = true;
    this.group.add(corridorSlab);

    // Inner Playing Apron (Photo #1 & #2 classic sage-green acrylic street court, top = 0.020!)
    const sageApronMat = new THREE.MeshStandardMaterial({
      map: createAcrylicSportTexture('#4d7863', 5, 8),
      roughness: 0.85,
      metalness: 0.02,
    });
    sageApronMat.userData.shelteredUnderBridge = true;
    const sageApron = new THREE.Mesh(new THREE.BoxGeometry(22.6, 0.008, 34.0), sageApronMat);
    sageApron.position.y = 0.016;
    sageApron.receiveShadow = true;
    this.group.add(sageApron);

    // Playing Court Slab (crisp sky-blue / teal-green contrast, top strictly at y = 0.030!)
    const courtMat = new THREE.MeshStandardMaterial({
      map: createAcrylicSportTexture('#2b7cb3', 4, 7),
      roughness: 0.84,
      metalness: 0.02,
    });
    courtMat.userData.shelteredUnderBridge = true;
    const courtSlab = new THREE.Mesh(
      new THREE.BoxGeometry(COURT.WIDTH + 0.16, 0.010, COURT.LENGTH + 0.16),
      courtMat
    );
    courtSlab.position.y = 0.025; // Bottom at 0.020, top cleanly at y = 0.030!
    courtSlab.receiveShadow = true;
    this.group.add(courtSlab);

    addStandardCourtLines(this.group, 0xffffff, 0.078, 0.045);

    // === PARALLEL ASPHALT CITY ROADS (柏油路) ALONG BOTH SIDES OF THE HIGHWAY (Photo #2!) ===
    const asphaltTex = createAsphaltRoadTexture();
    const asphaltMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.88,
      metalness: 0.04,
    });
    const sidewalkTex = createWeatheredConcreteTexture('#b2b6bc', true);
    sidewalkTex.repeat.set(2, 65);
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      roughness: 0.9,
      metalness: 0.02,
    });
    const curbMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 });

    [-1, 1].forEach((side) => {
      // Inner sidewalk right outside the court chain-link fence (x = ±16.0, bottom at y=0.01 -> top 0.15)
      const innerWalk = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 520), sidewalkMat);
      innerWalk.position.set(side * 16.0, 0.08, 0);
      innerWalk.receiveShadow = true;
      this.group.add(innerWalk);

      // Wide 2-Lane Asphalt City Street (柏油路, cleanly separated at y = 0.008 above baseGround y = 0.00!)
      const road = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 520), asphaltMat);
      road.rotation.x = -Math.PI / 2;
      road.position.set(side * 23.7, 0.008, 0);
      road.receiveShadow = true;
      this.group.add(road);

      // Outer sidewalk & concrete curb bordering the residential apartment blocks (ZERO coplanar overlap!)
      const outerWalk = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 520), sidewalkMat);
      outerWalk.position.set(side * 32.0, 0.09, 0); // Spans 30.20 .. 33.80
      outerWalk.receiveShadow = true;
      this.group.add(outerWalk);

      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 520), curbMat);
      curb.position.set(side * 30.04, 0.10, 0); // Spans 29.90 .. 30.18 (cleanly separated from outerWalk!)
      this.group.add(curb);
    });
  }

  /**
   * Infinitely Stretching Elevated Highway Viaduct (無限延伸高速公路高架橋 — Photo #1 & #2):
   * - Total span 520m (z = -260..+260) disappearing naturally into distant horizon fog!
   * - Twin concrete box-girder expressway decks with central + side dark steel maintenance grates (Photo #1!)
   * - Massive twin cylindrical concrete piers & flared hammerhead caps repeating every 32m!
   */
  _buildInfiniteHighwayViaduct() {
    const beamConcreteTex = createWeatheredConcreteTexture('#9d9b93', false);
    beamConcreteTex.repeat.set(3, 36);
    const deckConcreteMat = new THREE.MeshStandardMaterial({
      map: createWeatheredConcreteTexture('#787b78', true),
      roughness: 0.91,
      metalness: 0.04,
    });
    const boxGirderMat = new THREE.MeshStandardMaterial({
      map: beamConcreteTex,
      roughness: 0.88,
      metalness: 0.04,
    });
    const grateMat = new THREE.MeshStandardMaterial({
      map: createBridgeGrateTexture(),
      roughness: 0.78,
      metalness: 0.28,
    });
    const pierMat = new THREE.MeshStandardMaterial({
      map: createWeatheredConcreteTexture('#a5a39b', true),
      roughness: 0.9,
      metalness: 0.02,
    });
    const parapetMat = createCelMaterial({ color: 0x64748b, bands: 2, shadowTint: 0x334155 });

    const deckY = 12.75; // Clear underside >= 11.4m (well above max jump spike apex!)
    const bridgeW = 31.0; // Full semi-indoor shelter covering x in [-15.5, +15.5]
    const bridgeL = 520;  // Stretches past the horizon fog in both -Z and +Z!

    // 1. Main Overhead Highway Deck Slab (upper expressway roadbed)
    const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(bridgeW, 0.78, bridgeL), deckConcreteMat);
    upperDeck.position.set(0, deckY + 0.52, 0);
    upperDeck.castShadow = true;
    upperDeck.receiveShadow = true;
    this.group.add(upperDeck);

    // 2. Twin Parallel Prestressed Concrete Box-Girder Carriageways + Sloped Wing Flanges (Photo #1 profile!)
    [-7.4, 7.4].forEach((gx) => {
      const boxBody = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.32, bridgeL), boxGirderMat);
      boxBody.position.set(gx, deckY - 0.56, 0);
      boxBody.castShadow = true;
      boxBody.receiveShadow = true;
      this.group.add(boxBody);

      // Sloped outer highway deck soffit wings
      const outerWing = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.44, bridgeL), boxGirderMat);
      outerWing.position.set(gx + (gx < 0 ? -5.8 : 5.8), deckY - 0.14, 0);
      outerWing.rotation.z = gx < 0 ? 0.18 : -0.18;
      outerWing.castShadow = true;
      this.group.add(outerWing);
    });

    // 3. Central & Side Dark Steel Lattice Grate Channels Running Endlessly Along the Underside (Photo #1!)
    const centerGrate = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.24, bridgeL), grateMat);
    centerGrate.position.set(0, deckY - 1.12, 0);
    this.group.add(centerGrate);

    [-12.6, 12.6].forEach((sx) => {
      const sideGrate = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.22, bridgeL), grateMat);
      sideGrate.position.set(sx, deckY - 0.42, 0);
      this.group.add(sideGrate);
    });

    // 4. Highway Concrete Parapets, Acoustic Side Barriers & Upper Expressway Light Poles
    const baffleMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.72,
      metalness: 0.18,
    });
    [-bridgeW * 0.49, bridgeW * 0.49].forEach((bx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.45, bridgeL), parapetMat);
      rail.position.set(bx, deckY + 1.56, 0);
      this.group.add(rail);

      const eave = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.45, bridgeL), baffleMat);
      eave.position.set(bx, deckY - 0.28, 0);
      eave.rotation.z = bx < 0 ? 0.16 : -0.16;
      eave.castShadow = true;
      this.group.add(eave);
    });

    // 5. Repeating Massive Twin-Column Concrete Highway Piers every 32m into Infinity (z = ±24..±248)!
    const muralMatA = new THREE.MeshStandardMaterial({ map: createPierMuralTexture(0), roughness: 0.72 });
    const muralMatB = new THREE.MeshStandardMaterial({ map: createPierMuralTexture(1), roughness: 0.72 });

    const pierZList = [];
    for (let z = 24; z <= 248; z += 32) {
      pierZList.push(-z, z);
    }

    pierZList.forEach((pz, pIdx) => {
      // Heavy transverse concrete pier cap supporting the twin highway box girders
      const cap = new THREE.Mesh(new THREE.BoxGeometry(25.2, 1.62, 2.55), pierMat);
      cap.position.set(0, 10.68, pz);
      if (Math.abs(pz) <= 90) cap.castShadow = true;
      this.group.add(cap);

      // Tapered concrete corbel haunches (Photo #2!)
      [-10.4, 10.4].forEach((hx) => {
        const haunch = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 2.35), pierMat);
        haunch.position.set(hx, 9.65, pz);
        haunch.rotation.z = hx < 0 ? -0.26 : 0.26;
        this.group.add(haunch);
      });

      // Twin chunky cylindrical concrete piers spaced cleanly outside the court (base >= y = 0.02!)
      [-7.9, 7.9].forEach((px, cIdx) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.56, 10.20, 10), pierMat);
        col.position.set(px, 5.12, pz); // Bottom face at y = 0.02, cleanly above corridor slab top (0.012)!
        if (Math.abs(pz) <= 90) {
          col.castShadow = true;
          col.receiveShadow = true;
        }
        this.group.add(col);

        // Civic park mural signboard on the two closest court-facing piers (z = ±24)
        if (Math.abs(pz) === 24) {
          const panel = new THREE.Mesh(
            new THREE.BoxGeometry(2.15, 1.12, 0.08),
            (pIdx + cIdx) % 2 === 0 ? muralMatA : muralMatB
          );
          panel.position.set(px, 3.2, pz + (pz < 0 ? 1.52 : -1.52));
          this.group.add(panel);
        }
      });
    });

    // 6. Industrial Under-Bridge Hanging Floodlights (Warm Orange Sodium & Cool White LEDs for 🌙 月亮 Night mode!)
    const fixtureHousingMat = createCelMaterial({ color: 0x1e293b, bands: 2 });
    const lampPositions = [
      [-5.7, -11.0, 0xffd28a],
      [5.7, -11.0, 0xe0f2fe],
      [-5.7, 0.0, 0xe0f2fe],
      [5.7, 0.0, 0xffd28a],
      [-5.7, 11.0, 0xffd28a],
      [5.7, 11.0, 0xe0f2fe],
    ];
    lampPositions.forEach(([lx, lz, coneHex]) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, 0.55), fixtureHousingMat);
      box.position.set(lx, 11.24, lz);
      this.group.add(box);

      const lamp = new THREE.Mesh(
        new THREE.PlaneGeometry(0.82, 0.42),
        new THREE.MeshBasicMaterial({ color: 0x64748b })
      );
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(lx, 11.11, lz);
      this.group.add(lamp);
      this.floodlightLamps.push(lamp);
      this.lightFixturePositions.push(new THREE.Vector3(lx, 11.1, lz));

      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(4.8, 10.6, 14, 1, true),
        new THREE.MeshBasicMaterial({
          color: coneHex,
          transparent: true,
          opacity: 0.09,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      cone.position.set(lx, 5.8, lz);
      cone.visible = false;
      this.group.add(cone);
      this.floodlightCones.push(cone);
    });
  }

  /**
   * Dense Taiwanese Urban Residential Towers & Neighborhood Houses (Photo #1 & #2)
   * Lining both sides behind the asphalt roads + clustered behind the distant highway corridor,
   * backed by a single continuous hazy distant mountain ridge (zero Z-fighting!).
   */
  _buildUrbanBuildingsAndHorizon() {
    const palettes = [
      { wall: '#e2dfd9', trim: '#94a3b8' }, // Pale warm concrete tower (Photo #2 left!)
      { wall: '#d6cfc4', trim: '#78716c' }, // Beige Taiwanese apartment tile
      { wall: '#cbd5e1', trim: '#64748b' }, // Cool silver-gray high-rise
      { wall: '#d9c5b2', trim: '#9a3412' }, // Warm brick-trimmed residential block (Photo #2 right!)
      { wall: '#e5e7eb', trim: '#475569' }, // Light modern condo
    ];

    const styleMats = palettes.map((p, idx) => {
      const cols = 4 + (idx % 3);
      const rows = 8 + (idx % 4) * 2;
      const dayMat = new THREE.MeshStandardMaterial({
        map: createApartmentFacadeTexture(p.wall, p.trim, cols, rows, false),
        roughness: 0.86,
        metalness: 0.04,
      });
      const nightMat = new THREE.MeshStandardMaterial({
        map: createApartmentFacadeTexture(p.wall, p.trim, cols, rows, true),
        roughness: 0.84,
        metalness: 0.04,
        emissive: new THREE.Color(0x3a2e1a),
        emissiveIntensity: 0.35,
      });
      return { dayMat, nightMat };
    });

    const roofMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.92 });
    const brickWallMat = new THREE.MeshStandardMaterial({ color: 0x9a4a3a, roughness: 0.9 });
    const tankMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.55, metalness: 0.35 });

    const spawnBuilding = (x, z, w, h, d, styleIdx) => {
      const pair = styleMats[styleIdx % styleMats.length];
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), pair.dayMat);
      b.position.set(x, h * 0.5, z);
      if (Math.abs(z) < 85 && Math.abs(x) < 65) {
        b.receiveShadow = true;
      }
      this.group.add(b);
      this.buildingPairs.push({ mesh: b, dayMat: pair.dayMat, nightMat: pair.nightMat });

      // Rooftop parapet / penthouse box & classic Taiwanese stainless-steel water tank!
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.55, d + 0.3), roofMat);
      cap.position.set(x, h + 0.27, z);
      this.group.add(cap);

      if (h > 14 && (styleIdx % 2 === 0)) {
        const pent = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 2.6, d * 0.38), roofMat);
        pent.position.set(x, h + 1.5, z);
        this.group.add(pent);
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.8, 10), tankMat);
        tank.position.set(x + w * 0.26, h + 1.2, z - d * 0.22);
        this.group.add(tank);
      }
    };

    // 1. Primary Urban Apartment Rows Lining BOTH Sides Right Behind the Asphalt Roads (x ~ ±43..±64)
    // Deterministic seeded layout so the skyline looks natural, varied & never overlaps!
    const seed = (n) => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return s - Math.floor(s);
    };

    let bIdx = 0;
    [-1, 1].forEach((side) => {
      // Front row along outer sidewalk (x ~ ±43)
      for (let z = -205; z <= 205; z += 18.5) {
        bIdx++;
        const r1 = seed(bIdx);
        const r2 = seed(bIdx + 91);
        const w = 11.5 + r1 * 5.5;
        const d = 13.0 + r2 * 3.8;
        // Mix of tall Taiwanese high-rise apartment towers (24~42m, like Photo #2!) and mid-rise 5F-8F condos (14~22m)
        const h = r1 > 0.38 ? 24 + r2 * 20 : 12 + r2 * 11;
        const bx = side * (36.5 + w * 0.5 + r2 * 3.5);
        spawnBuilding(bx, z + (r1 - 0.5) * 2.2, w, h, d, bIdx);
      }

      // Second deeper background skyline row (x ~ ±66..±82) adding rich metropolitan depth!
      for (let z = -195; z <= 195; z += 24) {
        bIdx++;
        const r1 = seed(bIdx + 33);
        const r2 = seed(bIdx + 177);
        const w = 14 + r1 * 7;
        const d = 16 + r2 * 6;
        const h = 28 + r1 * 28;
        const bx = side * (64 + r2 * 14);
        spawnBuilding(bx, z, w, h, d, bIdx + 2);
      }

      // Classic Taiwanese red-brick low wall / community school perimeter near right sidewalk (Photo #2 detail!)
      if (side === 1) {
        const brickPerimeter = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.3, 180), brickWallMat);
        brickPerimeter.position.set(34.2, 1.15, 0);
        this.group.add(brickPerimeter);
      }
    });

    // 2. Distant Neighborhood Houses & Apartments Rising Behind the Highway Ends (Photo #1 background houses!)
    // Placed cleanly outside the highway carriageway at far Z so you see buildings framing the endless viaduct!
    [-1, 1].forEach((zSign) => {
      const zClusters = [
        [24, 148, 13, 16, 12],
        [-24, 152, 14, 19, 13],
        [36, 178, 16, 26, 15],
        [-35, 182, 15, 24, 14],
        [22, 206, 14, 21, 13],
        [-22, 212, 16, 28, 15],
      ];
      zClusters.forEach(([cx, cz, w, h, d], idx) => {
        spawnBuilding(cx, zSign * cz, w, h, d, idx + (zSign > 0 ? 3 : 1));
      });
    });

    // 3. Single Continuous Distant Misty Mountain Ridge on Far Horizon (Photo #1 blue-gray mountain silhouette, ZERO Z-fighting!)
    const segs = 128;
    const innerR = 218;
    const outerR = 266;
    const positions = [];
    const indices = [];
    for (let i = 0; i <= segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      // Natural undulating distant Taiwanese mountain silhouette (higher behind -Z horizon just like Photo #1!)
      const northBoost = Math.max(0, -sin) * 26;
      const ridgeH =
        16 +
        northBoost +
        Math.sin(ang * 3.0 + 0.6) * 12 +
        Math.sin(ang * 7.0 - 1.1) * 7 +
        Math.cos(ang * 11.0 + 0.4) * 3.5;

      positions.push(cos * innerR, -1.5, sin * innerR);
      positions.push(cos * outerR, Math.max(8, ridgeH), sin * outerR);
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      // Inward-facing winding toward the court!
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
    const mtnGeo = new THREE.BufferGeometry();
    mtnGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    mtnGeo.setIndex(indices);
    mtnGeo.computeVertexNormals();
    const mtnMat = new THREE.MeshStandardMaterial({
      color: 0x768fa8,
      roughness: 0.95,
      metalness: 0.0,
      emissive: new THREE.Color(0x28384c),
      emissiveIntensity: 0.24,
      fog: true,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
    });
    const mtnMesh = new THREE.Mesh(mtnGeo, mtnMat);
    this.group.add(mtnMesh);
  }

  /**
   * Tall Chain-Link Under-Bridge Court Fences, Urban Streetlamps Along Both Asphalt Roads,
   * Roadside Broadleaf Trees, Rest Benches & Stylized Parked Scooters / Cars (Photo #2!)
   */
  _buildFencesRoadsideAndProps() {
    const postMat = createCelMaterial({ color: 0x475569, bands: 2 });
    const fenceMat = new THREE.MeshBasicMaterial({
      map: createChainLinkTexture(36, 5),
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Tall galvanized chain-link fences enclosing BOTH sides of the court (Photo #2 height & rhythm!)
    const fenceH = 5.4;
    const fenceL = 72;
    [-14.6, 14.6].forEach((fx) => {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(fenceL, fenceH), fenceMat);
      panel.position.set(fx, fenceH * 0.5, 0);
      panel.rotation.y = Math.PI / 2;
      this.group.add(panel);

      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, fenceL), postMat);
      topBar.position.set(fx, fenceH, 0);
      const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, fenceL), postMat);
      midBar.position.set(fx, fenceH * 0.52, 0);
      this.group.add(topBar, midBar);

      for (let z = -fenceL * 0.5; z <= fenceL * 0.5 + 0.1; z += 4.0) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, fenceH, 6), postMat);
        post.position.set(fx, fenceH * 0.5, z);
        this.group.add(post);
      }
    });

    // Wooden & steel rest benches inside the right sideline
    const woodMat = createCelMaterial({ color: 0x92400e, bands: 2, shadowTint: 0x451a03 });
    [-6.5, 0.5, 7.5].forEach((bz) => {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.46, 3.2), woodMat);
      bench.position.set(11.4, 0.23, bz);
      this.group.add(bench);
    });

    // Urban Streetlamps along BOTH asphalt frontage roads (extending far along the highway!)
    const poleMat = createCelMaterial({ color: 0x64748b, bands: 2, shadowTint: 0x334155 });
    [-1, 1].forEach((side) => {
      for (let z = -150; z <= 150; z += 25) {
        const lx = side * 16.4;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 7.8, 7), poleMat);
        pole.position.set(lx, 3.9, z);
        this.group.add(pole);

        // Curved horizontal arm reaching out over the asphalt road
        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.1), poleMat);
        arm.position.set(lx + side * 1.0, 7.75, z);
        this.group.add(arm);

        const bulbMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1 });
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, 0.28), bulbMat);
        bulb.position.set(lx + side * 1.9, 7.64, z);
        this.group.add(bulb);
        this.streetLampBulbs.push(bulbMat);
      }
    });

    // Lush roadside street trees along the outer sidewalks (just outside the asphalt roads — Photo #1 & #2!)
    [-1, 1].forEach((side) => {
      for (let z = -140; z <= 140; z += 22) {
        const tree = createBroadleafTree(1.0 + ((Math.abs(z) * 7) % 10) * 0.03, { isNight: false });
        tree.position.set(side * 31.6, 0.08, z + (side > 0 ? 6 : -4));
        tree.rotation.y = (z * 0.7) % (Math.PI * 2);
        this.group.add(tree);
      }
    });

    // Stylized Parked Scooters & Cars Along the Asphalt Curb (Taiwanese under-bridge street vibe — Photo #2!)
    const scooterCols = [0x0ea5e9, 0xef4444, 0xf8fafc, 0x1e293b, 0xf59e0b, 0x10b981];
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.25 });

    // Row of parked scooters right beside the fence sidewalk
    [-18.5, -16.8, -15.2, -13.7, 14.2, 15.8, 17.5].forEach((sz, idx) => {
      const side = idx % 2 === 0 ? -1 : 1;
      const scGroup = new THREE.Group();
      const bodyMat = createCelMaterial({ color: scooterCols[idx % scooterCols.length], bands: 2 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 1.55), bodyMat);
      body.position.y = 0.56;
      const front = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.65, 0.36), bodyMat);
      front.position.set(0, 0.88, 0.52);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.78), wheelMat);
      seat.position.set(0, 0.86, -0.18);
      const w1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 10), wheelMat);
      w1.rotation.z = Math.PI / 2;
      w1.position.set(0, 0.24, 0.54);
      const w2 = w1.clone();
      w2.position.z = -0.52;
      scGroup.add(body, front, seat, w1, w2);
      scGroup.position.set(side * 16.4, 0.08, sz);
      scGroup.rotation.y = side * (Math.PI * 0.42 + (idx % 3) * 0.06);
      this.group.add(scGroup);
    });

    // Several parked sedans along the outer asphalt road shoulder
    const carSpecs = [
      [-28.2, -42, 0xf8fafc],
      [-28.2, 18, 0x475569],
      [-28.2, 56, 0x94a3b8],
      [28.2, -52, 0xe2e8f0],
      [28.2, -10, 0x1e293b],
      [28.2, 34, 0xef4444],
    ];
    carSpecs.forEach(([cx, cz, hex]) => {
      const car = new THREE.Group();
      const paint = createCelMaterial({ color: hex, bands: 2 });
      const lower = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.72, 4.3), paint);
      lower.position.y = 0.62;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.64, 2.2), glassMat);
      cabin.position.set(0, 1.24, -0.15);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.12, 1.85), paint);
      roof.position.set(0, 1.58, -0.15);
      [
        [-0.92, 0.34, 1.32],
        [0.92, 0.34, 1.32],
        [-0.92, 0.34, -1.32],
        [0.92, 0.34, -1.32],
      ].forEach(([wx, wy, wz]) => {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12), wheelMat);
        wh.rotation.z = Math.PI / 2;
        wh.position.set(wx, wy, wz);
        car.add(wh);
      });
      car.add(lower, cabin, roof);
      car.position.set(cx, 0, cz);
      this.group.add(car);
    });
  }

  _buildScoreboard() {
    this.sb = createSharedScoreboardCanvas();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 1.6, 0.22),
      createCelMaterial({ color: 0x1e293b, bands: 2 })
    );
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(4.5, 1.38),
      new THREE.MeshBasicMaterial({ map: this.sb.tex })
    );
    screen.position.z = 0.12;
    const board = new THREE.Group();
    board.position.set(0, 4.2, -19.8);
    board.add(frame, screen);
    this.group.add(board);
    this.updateScoreboard3D(0, 0, 'UNDER-BRIDGE 3v3', 0, 0);
  }

  _buildStreetCrowd() {
    this.crowd = createCrowdController(
      this.group,
      [0xf97316, 0x0ea5e9, 0x1e293b, 0xfacc15, 0xe11d48, 0xf8fafc, 0x10b981],
      0xfdba74
    );
    this.crowd.spawnOrganicGallery({
      axis: 'z',
      range: [-9.5, 9.5],
      frontCoord: -9.8,
      outwardSign: -1,
      faceYaw: Math.PI / 2,
      baseY: 0,
      rows: 2,
      rowSpacing: 1.05,
      rowDensities: [0.76, 0.46],
      rowBaseSteps: [1.05, 1.35],
      stickProb: 0.14,
      rowPostures: ['seated', 'standing'],
    });
    [-7.3, -5.8, -0.3, 1.1, 6.8, 8.2].forEach((bz) => {
      if (Math.random() < 0.85) {
        this.crowd.spawn(11.35, 0.46, bz, -Math.PI / 2, 0.12, 'seated');
      }
    });
    this.crowd.spawnOrganicGallery({
      axis: 'z',
      range: [-9.5, 9.5],
      frontCoord: 12.6,
      outwardSign: 1,
      faceYaw: -Math.PI / 2,
      baseY: 0,
      rows: 2,
      rowSpacing: 0.95,
      rowDensities: [0.58, 0.30],
      rowBaseSteps: [1.15, 1.5],
      stickProb: 0.16,
      rowPostures: ['standing', 'standing'],
    });
  }

  updateScoreboard3D(pScore, oScore, label = 'UNDER-BRIDGE 3v3', pSets = 0, oSets = 0) {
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

    // Toggle glowing urban apartment windows & warm roadside streetlamps on 🌙 月亮 / 🌇 黃昏!
    const isNightish = Boolean(env?.isNight || env?.timeOfDay === 'sunset');
    if (isNightish !== this._lastNightState) {
      this._lastNightState = isNightish;
      for (const pair of this.buildingPairs) {
        pair.mesh.material = isNightish ? pair.nightMat : pair.dayMat;
      }
      const bulbHex = isNightish ? 0xfef08a : 0xcbd5e1;
      for (const mat of this.streetLampBulbs) {
        mat.color.setHex(bulbHex);
      }
    }
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
