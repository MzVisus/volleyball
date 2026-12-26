import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createBallCart,
  createCrowdController,
  createFoldingChair,
  createSharedScoreboardCanvas,
} from './VenueCommon.js';

/**
 * Venue #4 (Indoor): PrivateClubGym (鐵皮鋼構排球館 — 忠實還原使用者上傳的台灣民營球館實景！)
 * - Authentic Taiwanese private steel-frame indoor volleyball hall:
 *   * Pitched gable roof with dark charcoal H-beam portal frames, warm terracotta-tan insulated roof panels & closely spaced purlins
 *   * White corrugated metal upper side walls with bright side-mounted LED floodlights (wired to Glare system!)
 *   * Full-length draped white vinyl club sponsor tarps along both sides featuring colorful volleyball club emblems & team banners
 *   * Glossy Sky-Blue outer PVC mat + Vivid Tangerine-Orange inner volleyball court + crisp white lines & baseline emblem
 *   * Far-end silver/white roller-shutter gate + protective net + 2nd-floor mezzanine loft office with railings & warm lights!
 */

function createCorrugatedRoofTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Warm terracotta-tan insulated steel ceiling panels (exact match to photo!)
  ctx.fillStyle = '#c49678';
  ctx.fillRect(0, 0, 512, 512);

  // Fine vertical corrugated sheet ridges
  for (let x = 0; x < 512; x += 8) {
    ctx.fillStyle = x % 16 === 0 ? 'rgba(255,244,230,0.12)' : 'rgba(62,36,20,0.14)';
    ctx.fillRect(x, 0, 4, 512);
  }
  // Distinct dark steel purlin grid lines running across the roof slope!
  ctx.fillStyle = '#2b2826';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(0, y, 512, 7);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, y + 7, 512, 6);
    ctx.fillStyle = '#2b2826';
  }
  // Panel seam lines perpendicular to purlins
  ctx.fillStyle = 'rgba(40,24,14,0.28)';
  for (let x = 0; x < 512; x += 128) {
    ctx.fillRect(x, 0, 3, 512);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWhiteCorrugatedWallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#dfe5ec';
  ctx.fillRect(0, 0, 256, 256);

  // Vertical ribbed corrugated white steel wall panels
  for (let x = 0; x < 256; x += 12) {
    ctx.fillStyle = '#eef2f6';
    ctx.fillRect(x, 0, 5, 256);
    ctx.fillStyle = '#b4c0ce';
    ctx.fillRect(x + 8, 0, 4, 256);
  }
  // Horizontal steel girt bands
  ctx.fillStyle = 'rgba(71, 85, 105, 0.35)';
  ctx.fillRect(0, 80, 256, 5);
  ctx.fillRect(0, 175, 256, 5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createClubTarpBannerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');

  // Draped white vinyl club tarp with subtle fabric creases
  ctx.fillStyle = '#eef2f6';
  ctx.fillRect(0, 0, 1024, 384);
  for (let x = 0; x < 1024; x += 32) {
    const g = ctx.createLinearGradient(x, 0, x + 32, 0);
    g.addColorStop(0, 'rgba(148,163,184,0.10)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(148,163,184,0.08)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 32, 384);
  }

  // Dark vertical tarp panel dividers
  ctx.fillStyle = 'rgba(100,116,139,0.28)';
  [256, 512, 768].forEach((x) => ctx.fillRect(x, 0, 3, 384));

  // Repeat vibrant geometric volleyball club shield/wing logos (matching photo's orange/yellow/green/navy emblem!)
  const drawClubEmblem = (cx, cy) => {
    ctx.save();
    ctx.translate(cx, cy);
    // Green & navy diagonal swoosh base
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.moveTo(-88, 38);
    ctx.lineTo(78, 10);
    ctx.lineTo(54, 48);
    ctx.lineTo(-74, 54);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(-92, 16);
    ctx.lineTo(86, -16);
    ctx.lineTo(72, 14);
    ctx.lineTo(-82, 36);
    ctx.closePath();
    ctx.fill();

    // Central orange-gold angular volleyball badge
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-42, -38);
    ctx.lineTo(44, -44);
    ctx.lineTo(52, 16);
    ctx.lineTo(-34, 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner orange volleyball stripe accents
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.arc(4, -12, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(4, -12, 24, 0.2, 2.5);
    ctx.stroke();

    // Sponsor sub-logo text underneath
    ctx.fillStyle = '#1e293b';
    ctx.font = '900 22px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('排球俱樂部 VOLLEY CLUB', 0, 96);
    ctx.restore();
  };

  drawClubEmblem(128, 175);
  drawClubEmblem(384, 175);
  drawClubEmblem(896, 175);

  // Panel 3 (near net): Team player poster strip (matching the team photo banner near the net in the photo!)
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(520, 24, 240, 336);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 20px "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CLUB TEAM ROSTER', 640, 56);
  const jerseyCols = ['#dc2626', '#f8fafc', '#1e293b', '#0284c7', '#1e293b'];
  jerseyCols.forEach((col, i) => {
    const px = 546 + i * 46;
    ctx.fillStyle = '#f1c7a5';
    ctx.beginPath();
    ctx.arc(px, 118, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.fillRect(px - 14, 134, 28, 62);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(px - 12, 196, 24, 58);
  });

  // Top dark binding tape hem
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 1024, 10);
  ctx.fillRect(0, 374, 1024, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPVCFloorTexture(baseHex, sheenAlpha = 0.08) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Smooth glossy PVC sport flooring with subtle sheen & welded sheet lines
  for (let i = 0; i < 280; i++) {
    ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${sheenAlpha})` : 'rgba(15,23,42,0.035)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 14, 3 + Math.random() * 6);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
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
  tex.repeat.set(4, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRollerShutterTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#cfd8e3';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 10) {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, y, 256, 4);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, y + 7, 256, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class PrivateClubGym {
  constructor(scene) {
    this.id = 'private_club_gym';
    this.displayName = '鐵皮鋼構排球館';
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.elapsed = 0;
    this.lightFixturePositions = [];

    this._buildLighting();
    this._buildSteelHallAndGableRoof();
    this._buildOrangeBluePVCFloor();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0x1d4ed8, padColor: 0x1e40af, tapeColor: 0xffffff });
    this._buildMezzanineAndEndWall();
    this._buildClubProps();
    this._buildScoreboard();
    this._buildClubPlayersWaiting();
  }

  _buildLighting() {
    this.scene.background = new THREE.Color(0x1f242e);
    this.scene.fog = new THREE.Fog(0x1f242e, 34, 72);

    // Bright crisp indoor LED hall lighting with warm ceiling bounce!
    const hemi = new THREE.HemisphereLight(0xfffaf0, 0x3b4d63, 1.15);
    this.group.add(hemi);

    const key = new THREE.DirectionalLight(0xfff7e6, 2.05);
    key.position.set(-7, 13, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 42;
    key.shadow.camera.left = -12;
    key.shadow.camera.right = 12;
    key.shadow.camera.top = 15;
    key.shadow.camera.bottom = -15;
    key.shadow.bias = -0.0005;
    this.group.add(key);

    const sideFill = new THREE.DirectionalLight(0xe0f2fe, 0.78);
    sideFill.position.set(8, 10, -8);
    this.group.add(sideFill);

    // Iconic Side-Mounted High-Intensity White LED Floodlights along BOTH Upper Walls (matching the bright glare spots in the photo!)
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const casingMat = createCelMaterial({ color: 0x1e293b, bands: 2 });
    const glowHaloMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    [-10.5, -5.2, 0, 5.2, 10.5].forEach((z) => {
      [-7.05, 7.05].forEach((x) => {
        const y = 7.45;
        this.lightFixturePositions.push(new THREE.Vector3(x, y, z));

        const housing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.65), casingMat);
        housing.position.set(x, y, z);
        housing.rotation.z = x < 0 ? -0.45 : 0.45;

        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.32), lampMat);
        face.position.set(x + (x < 0 ? 0.16 : -0.16), y - 0.08, z);
        face.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
        face.rotation.x = 0.45;

        const halo = new THREE.Mesh(new THREE.CircleGeometry(0.85, 16), glowHaloMat);
        halo.position.set(x + (x < 0 ? 0.22 : -0.22), y - 0.08, z);
        halo.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;

        this.group.add(housing, face, halo);
      });
    });
  }

  _buildSteelHallAndGableRoof() {
    // Cozy authentic single-court Taiwanese steel hall proportions: Width = 15.2m (x in [-7.6, 7.6]), Length = 29m (z in [-14.5, 14.5])
    const halfW = 7.6;
    const halfL = 14.5;
    const eaveH = 7.8;
    const ridgeH = 10.6;
    const slopeDx = halfW + 0.3;
    const slopeDy = ridgeH - eaveH;
    const slopeLen = Math.hypot(slopeDx, slopeDy);
    const slopeAng = Math.atan2(slopeDy, slopeDx);

    const steelMat = createCelMaterial({ color: 0x202731, bands: 2, shadowTint: 0x0b0f17, rimStrength: 0.22 });
    const whiteWallMat = createCelMaterial({
      map: createWhiteCorrugatedWallTexture(),
      bands: 2,
      shadowTint: 0x64748b,
      rimStrength: 0.05,
    });
    const roofMat = createCelMaterial({
      map: createCorrugatedRoofTexture(),
      bands: 2,
      shadowTint: 0x523526,
      highlightBoost: 1.06,
      side: THREE.DoubleSide,
    });
    const tarpMat = createCelMaterial({
      map: createClubTarpBannerTexture(),
      bands: 2,
      shadowTint: 0x94a3b8,
      rimStrength: 0.04,
      side: THREE.DoubleSide,
    });

    // 1. Left & Right White Corrugated Steel Side Walls + Draped White Club Vinyl Tarps on Lower Half!
    [-1, 1].forEach((side) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.32, eaveH, halfL * 2), whiteWallMat);
      wall.position.set(side * halfW, eaveH / 2, 0);
      this.group.add(wall);

      // Iconic White Vinyl Club Tarp Curtain covering lower 3.35m along both sidelines!
      const tarp = new THREE.Mesh(new THREE.PlaneGeometry(halfL * 2 - 1.2, 3.35), tarpMat);
      tarp.position.set(side * (halfW - 0.34), 1.68, 0);
      tarp.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      this.group.add(tarp);

      // Pitched Gable Roof Slope Panel (warm terracotta-tan insulated roof with purlin ribs!)
      const roofPanel = new THREE.Mesh(new THREE.PlaneGeometry(slopeLen, halfL * 2 + 0.8), roofMat);
      roofPanel.position.set(side * (halfW * 0.5), (eaveH + ridgeH) * 0.5, 0);
      roofPanel.rotation.x = Math.PI / 2;
      roofPanel.rotation.y = side < 0 ? -slopeAng : slopeAng;
      this.group.add(roofPanel);
    });

    // 2. Dark Charcoal H-Beam Portal Frames (立柱 + 人字形斜屋頂鋼樑) every 5.6m!
    for (let z = -14.0; z <= 14.1; z += 5.6) {
      [-halfW + 0.25, halfW - 0.25].forEach((cx) => {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.34, eaveH, 0.34), steelMat);
        col.position.set(cx, eaveH / 2, z);
        this.group.add(col);
      });
      // Left & right angled H-beam rafters meeting cleanly at the ridge!
      [-1, 1].forEach((side) => {
        const rafter = new THREE.Mesh(new THREE.BoxGeometry(slopeLen - 0.15, 0.42, 0.28), steelMat);
        rafter.position.set(side * (halfW * 0.5), (eaveH + ridgeH) * 0.5 - 0.24, z);
        rafter.rotation.z = side < 0 ? slopeAng : -slopeAng;
        this.group.add(rafter);
      });
    }

    // Center Ridge Double Steel Spine Beam running full length of hall!
    const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.32, halfL * 2), steelMat);
    ridgeBeam.position.set(0, ridgeH - 0.22, 0);
    this.group.add(ridgeBeam);

    // Gable end triangular fill walls at North (-Z) & South (+Z)
    const endWallMat = createCelMaterial({ color: 0x2b323d, bands: 2, shadowTint: 0x111827 });
    [-halfL, halfL].forEach((ez) => {
      const endRect = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, ridgeH + 0.4, 0.4), endWallMat);
      endRect.position.set(0, (ridgeH + 0.4) / 2, ez);
      this.group.add(endRect);
    });
  }

  _buildOrangeBluePVCFloor() {
    // Glossy Sky-Blue Outer PVC Court Surround (exact photo shade!)
    const blueOuterMat = createCelMaterial({
      map: createPVCFloorTexture('#3d85b8', 0.1),
      bands: 2,
      shadowTint: 0x1d476b,
      highlightBoost: 1.14,
      rimStrength: 0.0,
      specStrength: 0.28,
      specThreshold: 0.88,
    });
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(15.6, 29.6), blueOuterMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -0.02;
    outer.receiveShadow = true;
    this.group.add(outer);

    // Vivid Glossy Tangerine-Orange Inner Volleyball Court (exact photo shade!)
    const orangeInnerMat = createCelMaterial({
      map: createPVCFloorTexture('#ee7d28', 0.12),
      bands: 3,
      shadowTint: 0x993e12,
      highlightBoost: 1.16,
      rimStrength: 0.0,
      specStrength: 0.30,
      specThreshold: 0.88,
    });
    const courtSlab = new THREE.Mesh(
      new THREE.BoxGeometry(COURT.WIDTH + 0.14, 0.038, COURT.LENGTH + 0.14),
      orangeInnerMat
    );
    courtSlab.position.y = -0.019;
    courtSlab.receiveShadow = true;
    addInvertedHullOutline(courtSlab, { color: 0x090d16, thickness: 0.02, distanceScale: 0.001 });
    this.group.add(courtSlab);

    addStandardCourtLines(this.group, 0xffffff, 0.075, 0.006);

    // Subtle painted blue-and-gold club floor decal on outer blue apron behind baseline (just like bottom-left of photo!)
    const decalCanvas = document.createElement('canvas');
    decalCanvas.width = 256;
    decalCanvas.height = 256;
    const dctx = decalCanvas.getContext('2d');
    dctx.clearRect(0, 0, 256, 256);
    dctx.strokeStyle = '#1e3a8a';
    dctx.lineWidth = 10;
    dctx.strokeRect(24, 24, 208, 208);
    dctx.fillStyle = '#eab308';
    dctx.beginPath();
    dctx.moveTo(48, 175);
    dctx.lineTo(132, 62);
    dctx.lineTo(212, 175);
    dctx.closePath();
    dctx.fill();
    dctx.fillStyle = '#2563eb';
    dctx.beginPath();
    dctx.arc(132, 134, 34, 0, Math.PI * 2);
    dctx.fill();
    const decalTex = new THREE.CanvasTexture(decalCanvas);
    decalTex.colorSpace = THREE.SRGBColorSpace;
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.6),
      new THREE.MeshBasicMaterial({ map: decalTex, transparent: true, opacity: 0.82 })
    );
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(-4.2, 0.003, 11.4);
    this.group.add(decal);
  }

  _buildMezzanineAndEndWall() {
    // Far-End (-Z = -14.2) Iconic White Roller-Shutter Door + 2nd-Floor Mezzanine Office Loft (matching photo background!)
    const shutterMat = createCelMaterial({ map: createRollerShutterTexture(), bands: 2, shadowTint: 0x475569 });
    const frameMat = createCelMaterial({ color: 0x1e293b, bands: 2 });
    const woodMat = createCelMaterial({ color: 0x785032, bands: 2, shadowTint: 0x3b2415 });
    const warmWinMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    const steelMat = createCelMaterial({ color: 0x334155, bands: 2 });

    // 1. Center White Roller-Shutter Door (鐵捲門)
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.8, 0.25), frameMat);
    doorFrame.position.set(0.4, 1.9, -14.15);
    const doorSheet = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 3.55), shutterMat);
    doorSheet.position.set(0.4, 1.85, -14.0);
    this.group.add(doorFrame, doorSheet);

    // 2. 2nd-Floor Mezzanine Slab & Viewing Office Rooms (二樓夾層休息室) above z = -12.6..-14.3!
    const mezzFloor = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.34, 2.4), frameMat);
    mezzFloor.position.set(0, 4.15, -13.2);
    this.group.add(mezzFloor);

    // Mezzanine room partitions, warm lit office windows & dark metal safety railings!
    const loftWall = new THREE.Mesh(new THREE.BoxGeometry(14.6, 2.6, 0.24), woodMat);
    loftWall.position.set(0, 5.55, -13.95);
    this.group.add(loftWall);

    [-3.6, 0.4, 4.2].forEach((wx, idx) => {
      const w = new THREE.Mesh(
        new THREE.PlaneGeometry(2.5, 1.5),
        idx === 1 ? shutterMat : warmWinMat
      );
      w.position.set(wx, 5.5, -13.8);
      this.group.add(w);
    });

    // Mezzanine railing bar & vertical balusters
    const mezzRail = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.08, 0.08), steelMat);
    mezzRail.position.set(0, 5.25, -12.05);
    this.group.add(mezzRail);
    for (let rx = -7.0; rx <= 7.0; rx += 1.0) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.05, 0.05), steelMat);
      post.position.set(rx, 4.72, -12.05);
      this.group.add(post);
    }

    // Left-side iron staircase leading up to the 2nd-floor mezzanine (just like photo's left background!)
    const stair = new THREE.Mesh(new THREE.BoxGeometry(1.3, 4.9, 0.25), steelMat);
    stair.position.set(-5.6, 2.1, -12.2);
    stair.rotation.x = 0.58;
    this.group.add(stair);

    // Protective fine divider net hanging across the far back wall
    const backNet = new THREE.Mesh(
      new THREE.PlaneGeometry(14.4, 4.0),
      new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    backNet.position.set(0, 2.0, -12.6);
    this.group.add(backNet);
  }

  _buildClubProps() {
    // Rolling ball cart & folding rest chairs tucked cleanly along the back corner (zero obstruction!)
    createBallCart(this.group, -5.8, -11.2, 0.35);
    createFoldingChair(this.group, 5.9, -11.4, -0.4, 0x1e3a5f);
    createFoldingChair(this.group, 5.9, -10.4, -0.4, 0x1e3a5f);
    createFoldingChair(this.group, 5.9, 11.2, -2.5, 0x334155);
  }

  _buildScoreboard() {
    this.sb = createSharedScoreboardCanvas();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 1.4, 0.2),
      createCelMaterial({ color: 0x0f172a, bands: 2 })
    );
    frame.position.set(0.4, 4.95, -12.0);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.95, 1.18), new THREE.MeshBasicMaterial({ map: this.sb.tex }));
    screen.position.set(0.4, 4.95, -11.88);
    this.group.add(frame, screen);
    this.updateScoreboard3D(0, 0, 'CLUB ARENA 3v3', 0, 0);
  }

  _buildClubPlayersWaiting() {
    // Club players & regulars: cozy 2-row sidelines hugging the banner walls (Row 1 seated on floor -> Row 2 standing)
    // plus organic watchers along the far rest zone & 2nd-floor mezzanine balcony!
    this.crowd = createCrowdController(this.group, [0xf97316, 0x0284c7, 0x1e293b, 0xf8fafc, 0x10b981, 0xfacc15], 0xffe4a8);
    [-1, 1].forEach((side) => {
      this.crowd.spawnOrganicGallery({
        axis: 'z',
        range: [-8.2, 8.2],
        frontCoord: side * 6.0,
        outwardSign: side,
        faceYaw: side === -1 ? Math.PI / 2 : -Math.PI / 2,
        baseY: 0,
        rows: 2,
        rowSpacing: 0.78,
        rowDensities: [0.74, 0.44],
        rowBaseSteps: [1.1, 1.38],
        stickProb: 0.08,
        rowPostures: ['seated', 'standing'],
      });
    });
    // Far baseline floor waiting zone (Row 1 seated -> Row 2 standing)
    this.crowd.spawnOrganicGallery({
      axis: 'x',
      range: [-5.6, 5.6],
      frontCoord: -11.3,
      outwardSign: -1,
      faceYaw: 0,
      baseY: 0,
      rows: 2,
      rowSpacing: 0.85,
      rowDensities: [0.70, 0.42],
      rowBaseSteps: [1.12, 1.4],
      stickProb: 0.08,
      rowPostures: ['seated', 'standing'],
    });
    // 2nd-floor mezzanine balcony watchers leaning over rail
    this.crowd.spawnOrganicGallery({
      axis: 'x',
      range: [-5.2, 5.2],
      frontCoord: -12.45,
      outwardSign: -1,
      faceYaw: 0,
      baseY: 4.32,
      rows: 1,
      rowDensities: [0.58],
      rowBaseSteps: [1.35],
      stickProb: 0.06,
      rowPostures: ['standing'],
    });
  }

  updateScoreboard3D(pScore, oScore, label = 'CLUB ARENA 3v3', pSets = 0, oSets = 0) {
    this.sb.draw(pScore, oScore, label, pSets, oSets, '#f97316');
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
