import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createAnimePalmTree,
  createBroadleafTree,
  createChainLinkTexture,
  createCrowdController,
  createSharedScoreboardCanvas,
  createWindIndicator,
} from './VenueCommon.js';

/**
 * Venue #2: CampusNightCourt (校園星光夜場 — 實景還原＋對面校園大操場)
 * - Olive-green PU playing rectangle inside a Sky/Slate-Blue PU apron with crisp white lines
 * - Perimeter metallic chain-link fence (鐵絲圍網) with vertical steel posts
 * - Cream/white multi-story campus dormitory building on the right (+X) with warm glowing windows + tall palm trees
 * - Illuminated Taiwanese campus track-and-field (紅磚色六線 PU 操場跑道＋中央草地足球場＋司令台＋夜跑學生) directly across on the left (-X)
 * - Dark wooded mountain ridge across the back with twinkling hilltop lights + leafy campus trees
 * - 4 bright outdoor stadium night floodlights with warm volumetric cones + drifting night sparkles
 * - Silver steel referee stand, portable court-side LED scoreboard & cheering students outside the fence!
 */

function createPUTexture(baseHex, grainColor = 'rgba(255,255,255,0.06)') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle outdoor PU court matte grain + realistic scuffed court character
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 2 === 0 ? grainColor : 'rgba(15, 23, 42, 0.05)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 6, 3 + Math.random() * 5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDormWallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Cream/off-white Taiwanese university dorm facade
  ctx.fillStyle = '#e7dfd1';
  ctx.fillRect(0, 0, 512, 512);

  // Horizontal floor balcony slabs
  for (let floor = 0; floor < 5; floor++) {
    const y = floor * 98 + 20;
    ctx.fillStyle = '#bfb4a2';
    ctx.fillRect(0, y + 76, 512, 14);
    for (let col = 0; col < 4; col++) {
      const x = col * 120 + 24;
      const lit = (floor + col * 2) % 3 !== 0;
      ctx.fillStyle = lit ? '#fef08a' : '#263348';
      ctx.fillRect(x, y + 8, 76, 58);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 4;
      ctx.strokeRect(x, y + 8, 76, 58);
      // Window cross muntins
      ctx.beginPath();
      ctx.moveTo(x + 38, y + 8);
      ctx.lineTo(x + 38, y + 66);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a crisp 1024x1600 stadium track-and-field texture (mapped onto 42m x 68m):
 * - 6-lane terracotta-red PU running track with crisp white lane dividers, start/finish line & lane numbers
 * - Central night-lit grass soccer infield with white touchlines, center circle & penalty boxes
 */
function createTrackFieldTexture() {
  const W = 1024;
  const H = 1600;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const pxX = W / 42;
  const pxZ = H / 68;
  const cx = W * 0.5;
  const cy = H * 0.5;
  const halfStraight = 13.0 * pxZ;
  const outerR = 19.5;
  const laneW = 1.2;
  const lanes = 6;
  const innerR = outerR - lanes * laneW; // 12.3m

  const traceStadium = (rMeters) => {
    const rx = rMeters * pxX;
    const ry = rMeters * pxZ;
    ctx.beginPath();
    ctx.ellipse(cx, cy - halfStraight, rx, ry, 0, Math.PI, 0, false);
    ctx.lineTo(cx + rx, cy + halfStraight);
    ctx.ellipse(cx, cy + halfStraight, rx, ry, 0, 0, Math.PI, false);
    ctx.closePath();
  };

  // Outer campus grass apron around the oval
  ctx.fillStyle = '#1b3322';
  ctx.fillRect(0, 0, W, H);

  // Concrete outer curb lip
  traceStadium(outerR + 0.55);
  ctx.fillStyle = '#64748b';
  ctx.fill();

  // Terracotta-red PU running track base
  traceStadium(outerR);
  ctx.fillStyle = '#a83c32';
  ctx.fill();

  // Subtle matte PU grain over the red track
  ctx.save();
  traceStadium(outerR);
  ctx.clip();
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 224, 200, 0.05)' : 'rgba(40, 12, 10, 0.07)';
    ctx.fillRect(Math.random() * W, Math.random() * H, 5 + Math.random() * 6, 5 + Math.random() * 6);
  }
  ctx.restore();

  // 6 crisp white lane boundary lines
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.lineWidth = 3.5;
  for (let i = 0; i <= lanes; i++) {
    traceStadium(innerR + i * laneW);
    ctx.stroke();
  }

  // White start/finish line + staggered sprint marks on the court-facing straightaway (right side of canvas = +X toward volleyball court)
  const startXInner = cx + innerR * pxX;
  const startXOuter = cx + outerR * pxX;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(startXInner, cy);
  ctx.lineTo(startXOuter, cy);
  ctx.stroke();

  // Lane numbers (1..6) painted cleanly near start line
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < lanes; i++) {
    const lx = cx + (innerR + (i + 0.5) * laneW) * pxX;
    ctx.fillText(String(i + 1), lx, cy + 22);
  }

  // Central lush green grass infield
  traceStadium(innerR - 0.12);
  ctx.fillStyle = '#255232';
  ctx.fill();

  // Mowed grass stripes inside the central field
  ctx.save();
  traceStadium(innerR - 0.12);
  ctx.clip();
  for (let sy = 0; sy < H; sy += 64) {
    ctx.fillStyle = (sy / 64) % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(0, sy, W, 64);
  }
  ctx.restore();

  // Crisp white soccer pitch markings inside the grass infield
  const pitchHalfW = 9.2 * pxX;
  const pitchHalfH = 16.5 * pxZ;
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.78)';
  ctx.lineWidth = 3.2;
  ctx.strokeRect(cx - pitchHalfW, cy - pitchHalfH, pitchHalfW * 2, pitchHalfH * 2);

  // Halfway line & center circle
  ctx.beginPath();
  ctx.moveTo(cx - pitchHalfW, cy);
  ctx.lineTo(cx + pitchHalfW, cy);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(cx, cy, 3.4 * pxX, 3.4 * pxZ, 0, 0, Math.PI * 2);
  ctx.stroke();

  // North & South penalty boxes
  const penW = 5.4 * pxX;
  const penH = 4.2 * pxZ;
  ctx.strokeRect(cx - penW, cy - pitchHalfH, penW * 2, penH);
  ctx.strokeRect(cx - penW, cy + pitchHalfH - penH, penW * 2, penH);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export class CampusNightCourt {
  constructor(scene) {
    this.id = 'night_campus';
    this.displayName = '校園星光夜場（實景還原）';
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.elapsed = 0;
    this.palmCrowns = [];
    this.joggers = [];
    this.lightFixturePositions = [];
    this.floodlightCones = [];
    this.floodlightLamps = [];

    this._buildNightLighting();
    this._buildPUCourts();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0xdbeafe, padColor: null, tapeColor: 0xffffff });
    this.windIndicator = createWindIndicator(this.group, 6.2, -3.5);
    this._buildChainLinkFence();
    this._buildCampusSurroundings();
    this._buildCampusTrackField();
    this._buildFloodlightsAndProps();
    this._buildScoreboard();
    this._buildWatchingStudents();
  }

  _buildNightLighting() {
    // Deep velvety warm-night campus sky
    this.scene.background = new THREE.Color(0x0b101b);
    this.scene.fog = new THREE.Fog(0x0d1422, 42, 102);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.72);
    this.group.add(hemi);

    // Bright overhead outdoor stadium floodlight (warm-white high contrast!)
    const floodMain = new THREE.DirectionalLight(0xfff4d6, 2.05);
    floodMain.position.set(11, 16, 7);
    floodMain.castShadow = true;
    floodMain.shadow.mapSize.set(2048, 2048);
    floodMain.shadow.camera.near = 2;
    floodMain.shadow.camera.far = 48;
    floodMain.shadow.camera.left = -15;
    floodMain.shadow.camera.right = 15;
    floodMain.shadow.camera.top = 16;
    floodMain.shadow.camera.bottom = -16;
    floodMain.shadow.bias = -0.0005;
    this.group.add(floodMain);

    const floodBack = new THREE.DirectionalLight(0xbae6fd, 0.55);
    floodBack.position.set(-12, 13, -10);
    this.group.add(floodBack);
  }

  _buildPUCourts() {
    // 1. Wide Sky-Teal Blue PU Apron (exact color match to the photo's blue outer court!)
    const bluePuMat = createCelMaterial({
      map: createPUTexture('#5b9eb8'),
      bands: 2,
      shadowTint: 0x25445e,
      highlightBoost: 1.08,
      rimStrength: 0.0,
      specStrength: 0.12,
      specThreshold: 0.94,
    });
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(26.5, 44), bluePuMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(3.25, -0.018, 0);
    apron.receiveShadow = true;
    this.group.add(apron);

    // Outer dark night grass beyond the PU pad & extending past the track field on the left (-X)
    const grassMat = createCelMaterial({ color: 0x1c3523, bands: 2, rimStrength: 0 });
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(165, 145), grassMat);
    grass.rotation.x = -Math.PI / 2;
    grass.position.set(-16, -0.04, 0);
    this.group.add(grass);

    // 2. Olive/Sage Green PU Main Volleyball Court (18m x 9m, exact photo palette!)
    const greenPuMat = createCelMaterial({
      map: createPUTexture('#769658'),
      bands: 3,
      shadowTint: 0x2f472d,
      highlightBoost: 1.12,
      rimStrength: 0.0,
      specStrength: 0.14,
      specThreshold: 0.94,
    });
    const courtSlab = new THREE.Mesh(new THREE.BoxGeometry(COURT.WIDTH + 0.14, 0.036, COURT.LENGTH + 0.14), greenPuMat);
    courtSlab.position.y = -0.018;
    courtSlab.receiveShadow = true;
    addInvertedHullOutline(courtSlab, { color: 0x090d16, thickness: 0.025, distanceScale: 0.001 });
    this.group.add(courtSlab);

    addStandardCourtLines(this.group, 0xffffff, 0.075, 0.006);
  }

  _buildChainLinkFence() {
    // Iconic perimeter metallic chain-link fence (鐵絲圍網) from the photo!
    const fenceH = 4.2;
    const postMat = createCelMaterial({ color: 0x94a3b8, bands: 2, rimStrength: 0.3 });
    const fenceMatSide = new THREE.MeshBasicMaterial({
      map: createChainLinkTexture(24, 4),
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const fenceMatEnd = new THREE.MeshBasicMaterial({
      map: createChainLinkTexture(16, 4),
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const fx = 9.2;
    const fzBack = -14.8;
    const fzFront = 15.8;
    const sideLen = fzFront - fzBack;
    const midZ = (fzBack + fzFront) * 0.5;

    // Left & Right Fence Panels + Vertical Posts + Top/Mid Rails
    [-fx, fx].forEach((x) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sideLen, fenceH), fenceMatSide);
      mesh.position.set(x, fenceH / 2, midZ);
      mesh.rotation.y = Math.PI / 2;
      this.group.add(mesh);

      [fenceH, fenceH * 0.5].forEach((ry) => {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, sideLen, 6), postMat);
        rail.rotation.x = Math.PI / 2;
        rail.position.set(x, ry, midZ);
        this.group.add(rail);
      });

      for (let z = fzBack; z <= fzFront + 0.1; z += 3.8) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, fenceH + 0.15, 8), postMat);
        post.position.set(x, fenceH / 2, z);
        this.group.add(post);
      }
    });

    // Far-End & Behind-Player Fence Panels
    [fzBack, fzFront].forEach((z) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(fx * 2, fenceH), fenceMatEnd);
      mesh.position.set(0, fenceH / 2, z);
      this.group.add(mesh);

      const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, fx * 2, 6), postMat);
      topRail.rotation.z = Math.PI / 2;
      topRail.position.set(0, fenceH, z);
      this.group.add(topRail);

      for (let x = -fx; x <= fx + 0.1; x += 3.68) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, fenceH + 0.15, 8), postMat);
        post.position.set(x, fenceH / 2, z);
        this.group.add(post);
      }
    });
  }

  _buildCampusSurroundings() {
    // 1. Cream/White Multi-Story Campus Dormitory Building on the Right (just like the photo!)
    const dormMat = createCelMaterial({
      map: createDormWallTexture(),
      bands: 2,
      shadowTint: 0x3b4259,
      rimStrength: 0.15,
    });
    const dorm = new THREE.Mesh(new THREE.BoxGeometry(10, 17, 22), dormMat);
    dorm.position.set(19.5, 8.5, -13.5);
    addInvertedHullOutline(dorm, { color: 0x090d16, thickness: 0.05, distanceScale: 0 });
    this.group.add(dorm);

    // 2. Tall Royal Palm Trees right in front of the Dorm Building (iconic silhouette in the photo!)
    [
      [13.2, -11.5, 11.2],
      [14.6, -15.8, 12.6],
      [12.8, -5.2, 9.8],
      [-55.5, -24.0, 11.4],
      [-55.5, 22.0, 10.8],
    ].forEach(([px, pz, ph]) => {
      const { tree, crown } = createAnimePalmTree(ph, 0x4b3b2f, 0x163826);
      tree.position.set(px, 0, pz);
      tree.rotation.y = Math.random() * Math.PI * 2;
      this.group.add(tree);
      this.palmCrowns.push({ crown, phase: Math.random() * Math.PI * 2 });
    });

    // 3. Photo-Accurate Broadleaf Campus Trees along Back & Far Edge of the Track (keeping track view wide open!)
    [
      [-7.2, -18.5, 1.05],
      [-1.8, -19.2, 0.98],
      [4.2, -18.8, 1.02],
      [8.8, -18.2, 0.92],
      [-58.5, -18.0, 1.18],
      [-59.5, -9.5, 1.12],
      [-59.5, 9.5, 1.12],
      [-58.5, 18.0, 1.2],
      [-34.0, -39.0, 1.15],
      [-22.0, -38.5, 1.05],
    ].forEach(([tx, tz, sc]) => {
      const t = createBroadleafTree(sc, { isNight: true });
      t.position.set(tx, 0, tz);
      t.rotation.y = Math.random() * Math.PI * 2;
      this.group.add(t);
    });

    // 4. Distant Dark Mountain Ridge Silhouette + Twinkling Hilltop Lights!
    const mtnMat = new THREE.MeshBasicMaterial({ color: 0x0e1522 });
    [
      [-24, 6.5, -56, 22, 14],
      [-4, 8.5, -58, 28, 18],
      [18, 7.2, -56, 24, 15],
    ].forEach(([mx, my, mz, mr, mh]) => {
      const m = new THREE.Mesh(new THREE.ConeGeometry(mr, mh, 6), mtnMat);
      m.position.set(mx, my - 2, mz);
      this.group.add(m);
    });
    // Tiny warm distant hilltop lights (just like the photo!)
    const dotGeo = new THREE.SphereGeometry(0.14, 6, 6);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    [[-6, 11.2, -46], [-3.8, 11.6, -46], [1.4, 12.1, -47], [2.2, 12.0, -47]].forEach(([dx, dy, dz]) => {
      const d = new THREE.Mesh(dotGeo, dotMat);
      d.position.set(dx, dy, dz);
      this.group.add(d);
    });
  }

  /**
   * Builds a full illuminated Taiwanese campus track-and-field (校園操場) directly opposite the dorm building (-X side):
   * - Campus walkway between the chain-link fence and track outer curb
   * - 6-lane terracotta-red PU oval track + central grass soccer field
   * - North & South white soccer goals, far-side rostrum/bleachers (司令台), track floodlight towers & night joggers!
   */
  _buildCampusTrackField() {
    const trackCenterX = -33.0;
    const trackCenterZ = -1.0;

    // 1. Concrete campus walkway strip separating the volleyball fence (x = -9.2) from the track outer curb (x = -12.95)
    const walkwayMat = createCelMaterial({ color: 0x475569, bands: 2, rimStrength: 0.08 });
    const walkway = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 66), walkwayMat);
    walkway.rotation.x = -Math.PI / 2;
    walkway.position.set(-11.35, -0.008, trackCenterZ);
    this.group.add(walkway);

    // 2. Main 6-Lane Red PU Running Track + Central Soccer Grass Plane (42m x 68m)
    const trackMat = createCelMaterial({
      map: createTrackFieldTexture(),
      bands: 2,
      shadowTint: 0x3b1f22,
      highlightBoost: 1.08,
      rimStrength: 0.0,
      specStrength: 0.06,
      specThreshold: 0.96,
    });
    const trackPlane = new THREE.Mesh(new THREE.PlaneGeometry(42, 68), trackMat);
    trackPlane.rotation.x = -Math.PI / 2;
    trackPlane.position.set(trackCenterX, -0.01, trackCenterZ);
    trackPlane.receiveShadow = true;
    this.group.add(trackPlane);

    // 3. White 3D Soccer Goals at North & South ends of the central grass pitch
    const goalPipeMat = createCelMaterial({ color: 0xf1f5f9, bands: 2, rimStrength: 0.25 });
    const goalNetMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    [-17.4, 15.4].forEach((gz) => {
      const g = new THREE.Group();
      const gW = 4.6;
      const gH = 2.15;
      const gD = 1.25;
      const dir = gz < trackCenterZ ? -1 : 1;

      [-gW / 2, gW / 2].forEach((px) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, gH, 8), goalPipeMat);
        post.position.set(px, gH / 2, 0);
        g.add(post);
      });
      const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, gW + 0.1, 8), goalPipeMat);
      crossbar.rotation.z = Math.PI / 2;
      crossbar.position.set(0, gH, 0);
      g.add(crossbar);

      const backNet = new THREE.Mesh(new THREE.PlaneGeometry(gW, gH), goalNetMat);
      backNet.position.set(0, gH / 2, dir * gD);
      const topNet = new THREE.Mesh(new THREE.PlaneGeometry(gW, gD), goalNetMat);
      topNet.rotation.x = Math.PI / 2;
      topNet.position.set(0, gH, dir * gD * 0.5);
      g.add(backNet, topNet);

      g.position.set(trackCenterX, 0, gz);
      this.group.add(g);
    });

    // 4. Taiwanese School Rostrum & Concrete Bleachers (操場司令台＋階梯看台) along the far west side (x = -55.5)
    const rostrum = new THREE.Group();
    rostrum.position.set(-55.5, 0, trackCenterZ);
    const concreteMat = createCelMaterial({ color: 0x94a3b8, bands: 2, shadowTint: 0x334155, rimStrength: 0.1 });
    const roofMat = createCelMaterial({ color: 0x1e3a5f, bands: 2, shadowTint: 0x0f172a, rimStrength: 0.2 });
    const wallMat = createCelMaterial({ color: 0xe2e8f0, bands: 2, shadowTint: 0x475569, rimStrength: 0.1 });

    // Central raised rostrum stage
    const stageBase = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.4, 14), concreteMat);
    stageBase.position.set(0, 0.7, 0);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.6, 13.5), wallMat);
    backWall.position.set(-1.6, 3.2, 0);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.45, 15.2), roofMat);
    canopy.position.set(0.3, 5.1, 0);
    canopy.rotation.z = 0.08;
    addInvertedHullOutline(canopy, { color: 0x090d16, thickness: 0.04, distanceScale: 0 });
    rostrum.add(stageBase, backWall, canopy);

    // Warm fluorescent light strip under rostrum roof
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 0.14, 11.5),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    strip.position.set(1.2, 4.78, 0);
    rostrum.add(strip);

    // Side concrete stepped bleachers flanking the rostrum
    [-12.5, 12.5].forEach((bz) => {
      for (let step = 0; step < 4; step++) {
        const tier = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.48, 10.5), concreteMat);
        tier.position.set(1.4 - step * 0.95, 0.24 + step * 0.48, bz);
        rostrum.add(tier);
      }
    });
    this.group.add(rostrum);

    // 5. Track Floodlight Poles illuminating the red track & grass softly at night
    const tPoleMat = createCelMaterial({ color: 0x475569, bands: 2, rimStrength: 0.2 });
    const tLampMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    const tConeMat = new THREE.MeshBasicMaterial({
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.045,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    [
      [-13.5, -24.0],
      [-13.5, 22.0],
      [-52.5, -24.0],
      [-52.5, 22.0],
    ].forEach(([tx, tz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 13.5, 8), tPoleMat);
      pole.position.set(tx, 6.75, tz);
      this.group.add(pole);

      const head = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.65, 0.42), tLampMat);
      head.position.set(tx, 13.5, tz);
      head.lookAt(trackCenterX, 0.5, trackCenterZ);
      this.group.add(head);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(6.5, 13.5, 10, 1, true), tConeMat);
      cone.position.set(tx + (tx > trackCenterX ? -2.2 : 2.2), 6.8, tz);
      cone.rotation.z = tx > trackCenterX ? 0.28 : -0.28;
      this.group.add(cone);
    });

    // Soft ambient warm pool over the track so the terracotta lanes & white lines stay bright and readable at night
    const trackLight = new THREE.PointLight(0xffeed6, 1.65, 58, 1.25);
    trackLight.position.set(trackCenterX + 4, 14, trackCenterZ);
    this.group.add(trackLight);

    // 6. Night Jogging Students circling the PU running track!
    const joggerColors = [0x38bdf8, 0xf97316, 0xfacc15, 0x34d399];
    const headMat = createCelMaterial({ color: 0xfde2c4, bands: 2 });
    const shortMat = createCelMaterial({ color: 0x1e293b, bands: 2 });
    joggerColors.forEach((shirtHex, idx) => {
      const j = new THREE.Group();
      const shirtMat = createCelMaterial({ color: shirtHex, bands: 2, rimStrength: 0.35, rimColor: 0xfef08a });
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.58, 0.26), shirtMat);
      torso.position.y = 1.06;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), headMat);
      head.position.y = 1.54;
      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.72, 0.24), shortMat);
      legs.position.y = 0.42;
      j.add(torso, head, legs);
      this.group.add(j);

      this.joggers.push({
        group: j,
        centerX: trackCenterX,
        centerZ: trackCenterZ,
        halfStraight: 13.0,
        radius: 13.1 + (idx % 3) * 1.25, // Spread across lanes 1–3
        progress: idx * 0.24 + 0.08,
        speed: 0.022 + idx * 0.003,
        phase: idx * 1.7,
      });
    });
  }

  _buildFloodlightsAndProps() {
    const poleMat = createCelMaterial({ color: 0x475569, bands: 2, rimStrength: 0.25 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.06,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // 4 Tall Night Stadium Floodlight Poles around the court!
    [
      [-9.5, -10.5],
      [9.5, -10.5],
      [-9.5, 10.5],
      [9.5, 10.5],
    ].forEach(([fx, fz]) => {
      this.lightFixturePositions.push(new THREE.Vector3(fx, 11.2, fz));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 11.2, 10), poleMat);
      pole.position.set(fx, 5.6, fz);
      addInvertedHullOutline(pole, { color: 0x05070d, thickness: 0.02, distanceScale: 0 });
      this.group.add(pole);

      const head = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.52, 0.36), lampMat);
      head.position.set(fx, 11.2, fz);
      head.lookAt(0, 1, 0);
      this.group.add(head);
      this.floodlightLamps.push(head);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(4.2, 11.0, 12, 1, true), coneMat);
      cone.position.set(fx * 0.72, 5.8, fz * 0.78);
      cone.rotation.z = fx > 0 ? -0.32 : 0.32;
      this.group.add(cone);
      this.floodlightCones.push(cone);
    });

    // Silver Metal Referee Stand (exact match to the photo's right-side silver ref chair!)
    const steelMat = createCelMaterial({ color: 0xe2e8f0, bands: 2, rimStrength: 0.4 });
    const refChair = new THREE.Group();
    refChair.position.set(5.75, 0, 0);
    const plat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.7), steelMat);
    plat.position.y = 1.35;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.7), steelMat);
    rail.position.set(-0.32, 1.8, 0);
    refChair.add(plat, rail);
    [[-0.32, -0.32], [-0.32, 0.32], [0.32, -0.32], [0.32, 0.32]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.35, 8), steelMat);
      leg.position.set(lx, 0.675, lz);
      refChair.add(leg);
    });
    this.group.add(refChair);
  }

  _buildScoreboard() {
    this.sb = createSharedScoreboardCanvas();
    const frameMat = createCelMaterial({ color: 0x0f172a, bands: 2, rimStrength: 0.25 });
    const screenMat = new THREE.MeshBasicMaterial({ map: this.sb.tex });

    // Glowing Court-Side Portable Digital Scoreboard mounted on the Far Fence!
    const board = new THREE.Group();
    board.position.set(0, 3.1, -14.55);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.75, 0.22), frameMat);
    addInvertedHullOutline(frame, { color: 0x090d16, thickness: 0.025, distanceScale: 0 });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 1.52), screenMat);
    screen.position.z = 0.12;
    board.add(frame, screen);
    this.group.add(board);

    this.updateScoreboard3D(0, 0, 'CAMPUS NIGHT 3v3', 0, 0);
  }

  _buildWatchingStudents() {
    this.crowd = createCrowdController(this.group, [0x1e293b, 0x334155, 0x1e3a5f, 0x3f2e3e, 0xf97316, 0x0ea5e9], 0xfef08a);
    // Campus students clustered closely inside & right outside the chain-link fence (Row 1 seated dense -> Row 2-3 standing sparser!)
    this.crowd.spawnOrganicGallery({
      axis: 'z',
      range: [-9.2, 9.2],
      frontCoord: -7.6,
      outwardSign: -1,
      faceYaw: Math.PI / 2,
      baseY: 0,
      rows: 2,
      rowSpacing: 0.92,
      rowDensities: [0.78, 0.48],
      rowBaseSteps: [1.0, 1.25],
      stickProb: 0.22,
      rowPostures: ['seated', 'standing'],
    });
    // Students leaning & cheering from the campus walkway just outside the left fence (-10.2..-11.4)
    this.crowd.spawnOrganicGallery({
      axis: 'z',
      range: [-9.5, 9.5],
      frontCoord: -10.2,
      outwardSign: -1,
      faceYaw: Math.PI / 2,
      baseY: 0,
      rows: 2,
      rowSpacing: 1.0,
      rowDensities: [0.56, 0.28],
      rowBaseSteps: [1.2, 1.55],
      stickProb: 0.26,
      rowPostures: ['standing', 'standing'],
    });
    // Right sideline (toward dorm): 3 layered rows (Row 1 seated close -> Row 2 standing -> Row 3 sparse outside fence!)
    this.crowd.spawnOrganicGallery({
      axis: 'z',
      range: [-9.2, 9.2],
      frontCoord: 7.7,
      outwardSign: 1,
      faceYaw: -Math.PI / 2,
      baseY: 0,
      rows: 2,
      rowSpacing: 0.92,
      rowDensities: [0.80, 0.52],
      rowBaseSteps: [0.98, 1.22],
      stickProb: 0.24,
      rowPostures: ['seated', 'standing'],
    });
    this.crowd.spawnOrganicGallery({
      axis: 'z',
      range: [-9.0, 9.0],
      frontCoord: 10.3,
      outwardSign: 1,
      faceYaw: -Math.PI / 2,
      baseY: 0,
      rows: 1,
      rowDensities: [0.46],
      rowBaseSteps: [1.35],
      stickProb: 0.26,
      rowPostures: ['standing'],
    });
    // Far baseline: 2 organic rows (Row 1 seated -> Row 2 standing)
    this.crowd.spawnOrganicGallery({
      axis: 'x',
      range: [-6.6, 6.6],
      frontCoord: -15.6,
      outwardSign: -1,
      faceYaw: 0,
      baseY: 0,
      rows: 2,
      rowSpacing: 1.0,
      rowDensities: [0.72, 0.40],
      rowBaseSteps: [1.05, 1.38],
      stickProb: 0.28,
      rowPostures: ['seated', 'standing'],
    });
  }

  updateScoreboard3D(pScore, oScore, label = 'CAMPUS NIGHT 3v3', pSets = 0, oSets = 0) {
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

    // Gentle night breeze swaying the tall palm crowns!
    this.palmCrowns.forEach((p) => {
      p.crown.rotation.z = Math.sin(this.elapsed * 1.3 + p.phase) * 0.05;
    });

    // Animate night jogging students smoothly counter-clockwise around the oval PU track!
    this.joggers.forEach((jg) => {
      jg.progress = (jg.progress + dt * jg.speed) % 1;
      const straightLen = jg.halfStraight * 2;
      const curveLen = Math.PI * jg.radius;
      const perimeter = straightLen * 2 + curveLen * 2;
      let d = jg.progress * perimeter;
      let x = 0;
      let z = 0;
      let yaw = 0;

      if (d < straightLen) {
        // Court-facing straightaway (+X side, running toward -Z)
        x = jg.centerX + jg.radius;
        z = jg.centerZ + jg.halfStraight - d;
        yaw = Math.PI;
      } else if (d < straightLen + curveLen) {
        // North curve (-Z end, sweeping from +X to -X)
        const ang = ((d - straightLen) / curveLen) * Math.PI;
        x = jg.centerX + Math.cos(ang) * jg.radius;
        z = jg.centerZ - jg.halfStraight - Math.sin(ang) * jg.radius;
        yaw = Math.PI + ang;
      } else if (d < straightLen * 2 + curveLen) {
        // Far west straightaway (-X side, running toward +Z)
        const s = d - straightLen - curveLen;
        x = jg.centerX - jg.radius;
        z = jg.centerZ - jg.halfStraight + s;
        yaw = 0;
      } else {
        // South curve (+Z end, sweeping from -X to +X)
        const ang = ((d - straightLen * 2 - curveLen) / curveLen) * Math.PI;
        x = jg.centerX - Math.cos(ang) * jg.radius;
        z = jg.centerZ + jg.halfStraight + Math.sin(ang) * jg.radius;
        yaw = ang;
      }

      const bob = Math.abs(Math.sin(this.elapsed * 8.5 + jg.phase)) * 0.11;
      jg.group.position.set(x, bob, z);
      jg.group.rotation.y = yaw;
    });
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
