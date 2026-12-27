import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createAtmosphericHillsRing,
  createChainLinkTexture,
  createCrowdController,
  createMatchSidelineProps,
  createOuterFoothillWoodlandAndBushes,
  createRiverPebbleBank,
  createSharedScoreboardCanvas,
  createSkyShaderDome,
  createWindIndicator,
  getLushLawnTexture,
} from './VenueCommon.js';

/**
 * Venue #11 (Outdoor): SpringSakuraCourt (春高櫻花球場 — 室外場・依實景參考圖重製櫻花樹群)
 * - Photo-faithful Japanese Somei-Yoshino & Rosy Weeping Sakura trees:
 *   * Low-forking gnarled dark gray-brown trunks with wide umbrella-like spreading boughs & fine lacy twigs
 *   * Airy, delicate alpha-cutout 5-petal cherry-blossom spray clusters (InstancedMesh crossed foliage cards)
 *     so dark gnarled branches peek naturally through the feathery pink-and-white blossom clouds!
 *   * Natural mix of Pale Blush-White Somei-Yoshino (染井吉野櫻) & Rosy-Pink Weeping Sakura (粉紅枝垂櫻)
 * - Crisp spring blue sky, distant snow-capped mountain peak silhouette, yellow-white daffodil garden borders,
 *   mint-green & sky-blue hard court, fallen pink petal carpet & 340 wind/ball-reactive 3D tumbling petals!
 */

function createSpringHardCourtTexture(baseHex, addFallenPetals = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 520; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.04)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 4 + Math.random() * 5, 4 + Math.random() * 5);
  }

  if (addFallenPetals) {
    for (let i = 0; i < 24; i++) {
      const gx = Math.random() * 512;
      const gy = Math.random() * 512;
      const gr = 26 + Math.random() * 48;
      const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
      grad.addColorStop(0, 'rgba(255, 250, 224, 0.22)');
      grad.addColorStop(1, 'rgba(255, 250, 224, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }
    const petalCols = ['rgba(249,168,212,0.72)', 'rgba(251,207,232,0.78)', 'rgba(255,241,242,0.75)', 'rgba(244,114,182,0.52)'];
    for (let i = 0; i < 260; i++) {
      ctx.save();
      ctx.translate(Math.random() * 512, Math.random() * 512);
      ctx.rotate(Math.random() * Math.PI * 2);
      ctx.fillStyle = petalCols[i % petalCols.length];
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.5 + Math.random() * 3.5, 2.4 + Math.random() * 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(addFallenPetals ? 5 : 4, addFallenPetals ? 6 : 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an airy, lacy, high-detail painterly Cherry Blossom Spray Cluster Texture (256x256, transparent background)
 * - Draws 55+ individual delicate 5-petal sakura blossoms + fine dark twig wisps + warm flower centers
 * - Open lacy gaps around the perimeter let the gnarled tree branches & spring blue sky shine right through!
 */
function createSakuraBlossomSprayTexture(variant = 'blush_white') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  const isRosy = variant === 'rosy_pink';
  const palette = isRosy
    ? ['#f8bbd0', '#f48fb1', '#fce4ec', '#f9a8d4', '#f06292']
    : ['#fff5f8', '#fde7f0', '#fbcfe8', '#ffffff', '#f9bdd6'];
  const coreColor = isRosy ? '#d81b60' : '#f472b6';

  // Delicate dark twig skeleton wisps peeking between blossoms
  ctx.strokeStyle = 'rgba(66, 46, 40, 0.72)';
  ctx.lineCap = 'round';
  for (let t = 0; t < 6; t++) {
    const ang = (t / 6) * Math.PI * 2 + 0.3;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(128, 134);
    ctx.quadraticCurveTo(
      128 + Math.cos(ang + 0.25) * 44,
      128 + Math.sin(ang + 0.25) * 44,
      128 + Math.cos(ang) * 86,
      128 + Math.sin(ang) * 86
    );
    ctx.stroke();
  }

  // Soft airy blossom haze core (kept lacy so branches stay visible!)
  const haze = ctx.createRadialGradient(128, 128, 10, 128, 128, 102);
  haze.addColorStop(0.0, isRosy ? 'rgba(249, 168, 212, 0.42)' : 'rgba(255, 241, 246, 0.46)');
  haze.addColorStop(0.65, isRosy ? 'rgba(244, 143, 177, 0.16)' : 'rgba(253, 231, 240, 0.18)');
  haze.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = haze;
  ctx.beginPath();
  ctx.arc(128, 128, 102, 0, Math.PI * 2);
  ctx.fill();

  // Draw 64 crisp individual 5-petal cherry blossoms clustered organically with feathery edges!
  const drawFivePetalFlower = (fx, fy, r, fillHex, rot) => {
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(rot);
    ctx.fillStyle = fillHex;
    for (let p = 0; p < 5; p++) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.62, r * 0.36, r * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = coreColor;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.19, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  for (let i = 0; i < 66; i++) {
    // Organic Gaussian-like radial scatter: dense near bough center, feathery lacy blossoms at outer rim
    const rNorm = Math.pow(Math.random(), 0.72);
    const rad = rNorm * 104;
    const ang = Math.random() * Math.PI * 2;
    const fx = 128 + Math.cos(ang) * rad;
    const fy = 128 + Math.sin(ang) * rad;
    const flowerR = (10.5 + Math.random() * 8.5) * (1.05 - rNorm * 0.25);
    const col = palette[Math.floor(Math.random() * palette.length)];
    drawFivePetalFlower(fx, fy, flowerR, col, Math.random() * Math.PI * 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates yellow-and-white spring daffodil meadow strip texture (matching foreground garden in reference photo!)
 */
function createDaffodilBorderTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#4f8c44';
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 3 === 0 ? '#fef9c3' : i % 3 === 1 ? '#fde047' : '#ffffff';
    ctx.beginPath();
    ctx.arc(Math.random() * 256, Math.random() * 128, 2.2 + Math.random() * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a realistic gnarled wide-spreading Japanese Sakura tree skeleton (dark brown multi-level branches)
 * and appends lacy alpha-cutout blossom cluster transforms into shared InstancedMesh buckets!
 */
function buildPhotoAccurateSakuraTree(worldX, worldZ, scale, yaw, variant, barkMat, blossomBuckets) {
  const tree = new THREE.Group();
  tree.position.set(worldX, 0, worldZ);
  tree.rotation.y = yaw;

  const isWeeping = variant === 'rosy_pink';
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  const toWorld = (lx, ly, lz) => {
    const sx = lx * scale;
    const sy = ly * scale;
    const sz = lz * scale;
    return new THREE.Vector3(worldX + sx * cosY + sz * sinY, sy, worldZ - sx * sinY + sz * cosY);
  };

  const makeBranchTube = (pts, rStart, rEnd, radialSegs = 6, tubularSegs = 7) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x * scale, y * scale, z * scale)));
    const geo = new THREE.TubeGeometry(curve, tubularSegs, 1.0, radialSegs, false);
    const pos = geo.attributes.position;
    const center = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i <= tubularSegs; i++) {
      const t = i / tubularSegs;
      const rad = THREE.MathUtils.lerp(rStart, rEnd, t) * scale;
      curve.getPointAt(t, center);
      for (let j = 0; j <= radialSegs; j++) {
        const idx = i * (radialSegs + 1) + j;
        v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(rad).add(center);
        pos.setXYZ(idx, v.x, v.y, v.z);
      }
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, barkMat);
    mesh.castShadow = true;
    return mesh;
  };

  // 1. Short gnarled ancient trunk forking LOW (~1.8m–2.6m) like the reference photo!
  const leanX = (Math.random() - 0.5) * 0.35;
  const leanZ = (Math.random() - 0.5) * 0.35;
  tree.add(
    makeBranchTube(
      [
        [0, 0, 0],
        [leanX * 0.4, 0.9, leanZ * 0.4],
        [leanX * 0.85, 1.75, leanZ * 0.85],
        [leanX, 2.45, leanZ],
      ],
      0.34,
      0.21,
      7,
      6
    )
  );

  // 2. Six wide umbrella-spreading primary boughs -> secondary limbs -> fine lacy outer twigs!
  const boughCount = 6;
  const bucket = isWeeping ? blossomBuckets.rosy : blossomBuckets.blush;

  for (let b = 0; b < boughCount; b++) {
    const baseAng = (b / boughCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
    const spread = 3.2 + Math.random() * 1.3;
    const apexY = isWeeping ? 4.8 + Math.random() * 1.1 : 5.3 + Math.random() * 1.3;
    const startY = 1.85 + (b % 3) * 0.28;
    const dx = Math.cos(baseAng);
    const dz = Math.sin(baseAng);

    const p0 = [leanX * 0.85, startY, leanZ * 0.85];
    const p1 = [leanX + dx * spread * 0.36, startY + (apexY - startY) * 0.52, leanZ + dz * spread * 0.36];
    const p2 = [leanX + dx * spread * 0.74, apexY * 0.94, leanZ + dz * spread * 0.74];
    // Weeping/ancient outer bough tips droop gracefully outward!
    const p3 = [leanX + dx * spread, isWeeping ? apexY - 0.85 : apexY + 0.15, leanZ + dz * spread];

    tree.add(makeBranchTube([p0, p1, p2, p3], 0.155, 0.048, 5, 6));

    // Spawn 2 upward & outward secondary forks per primary bough
    for (let s = 0; s < 2; s++) {
      const forkAng = baseAng + (s === 0 ? -0.52 : 0.52) + (Math.random() - 0.5) * 0.2;
      const fLen = 1.6 + Math.random() * 0.9;
      const sx = p1[0] + Math.cos(forkAng) * fLen * 0.55;
      const sz = p1[2] + Math.sin(forkAng) * fLen * 0.55;
      const sy = p1[1] + 1.15 + Math.random() * 0.75;
      const ex = p1[0] + Math.cos(forkAng) * fLen;
      const ez = p1[2] + Math.sin(forkAng) * fLen;
      const ey = isWeeping ? sy - 0.35 : sy + 0.55;

      tree.add(makeBranchTube([p1, [sx, sy, sz], [ex, ey, ez]], 0.085, 0.028, 4, 5));

      // Lacy blossom spray clusters hugging the outer twigs (leaving interior branch structure clearly visible!)
      const sprayCenters = [
        [ex, ey, ez, 1.95 + Math.random() * 0.55],
        [sx, sy + 0.25, sz, 1.65 + Math.random() * 0.45],
      ];
      sprayCenters.forEach(([bx, by, bz, bSize]) => {
        bucket.push({
          pos: toWorld(bx, by, bz),
          size: bSize * scale,
          rotY: Math.random() * Math.PI,
          tilt: (Math.random() - 0.5) * 0.38,
          phase: Math.random() * Math.PI * 2,
        });
      });
    }

    // Outer weeping/spreading crown tip sprays
    [p2, p3].forEach(([bx, by, bz], idx) => {
      const sz = (idx === 1 ? 2.15 : 1.85) * scale * (0.88 + Math.random() * 0.28);
      bucket.push({
        pos: toWorld(bx, by + (idx === 1 && isWeeping ? -0.25 : 0.12), bz),
        size: sz,
        rotY: Math.random() * Math.PI,
        tilt: (Math.random() - 0.5) * 0.35,
        phase: Math.random() * Math.PI * 2,
      });
      // Extra drooping pink veil spray on weeping outer edge (matches left-center cascading sakura in photo!)
      if (isWeeping && idx === 1) {
        bucket.push({
          pos: toWorld(bx * 1.08, by - 0.95, bz * 1.08),
          size: 1.95 * scale,
          rotY: Math.random() * Math.PI,
          tilt: 0.15,
          phase: Math.random() * Math.PI * 2,
        });
      }
    });
  }

  // 3. Central tall crown shoot + light airy crown-top sprays
  const crownTop = [leanX + 0.1, 6.2, leanZ - 0.1];
  tree.add(
    makeBranchTube(
      [
        [leanX, 2.35, leanZ],
        [leanX - 0.2, 4.1, leanZ + 0.15],
        crownTop,
      ],
      0.13,
      0.038,
      5,
      5
    )
  );
  for (let c = 0; c < 4; c++) {
    const a = (c / 4) * Math.PI * 2 + 0.4;
    bucket.push({
      pos: toWorld(crownTop[0] + Math.cos(a) * 1.25, crownTop[1] + (c % 2) * 0.45, crownTop[2] + Math.sin(a) * 1.25),
      size: (2.05 + Math.random() * 0.5) * scale,
      rotY: Math.random() * Math.PI,
      tilt: (Math.random() - 0.5) * 0.32,
      phase: Math.random() * Math.PI * 2,
    });
  }

  return tree;
}

export class SpringSakuraCourt {
  constructor(scene) {
    this.id = 'spring_sakura';
    this.displayName = '春高櫻花球場';
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.elapsed = 0;
    this.blossomLayers = [];
    this.petalsMesh = null;
    this.petalsData = [];
    this.groundPetalsMesh = null;
    this.groundPetalsSlots = [];
    this.groundPetalCursor = 0;
    this.groundPetalActiveCount = 0;
    this.picnicSitters = [];
    this.strollingVisitors = [];
    this.lakeUniforms = null;
    this.vendingGlowMats = [];
    this._dummy = new THREE.Object3D();

    this._buildSpringSkyAndLighting();
    this._buildMintBlueCourt();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0xf8fafc, padColor: 0xf472b6, tapeColor: 0xffffff });
    this.windIndicator = createWindIndicator(this.group, 6.2, -3.5);
    this._buildSakuraGroveAndScenicBackdrop();
    this._buildJapaneseCampusBuildingsAndWalkways();
    this._buildSakuraPicnicParkAndWalkers();
    this._buildInteractiveSakuraPetals();
    this._buildScoreboard();
    this._buildSpringStudents();
  }

  _buildSpringSkyAndLighting() {
    this.scene.background = new THREE.Color(0x60a5fa);
    // Light, crisp spring-air fog so both Midground Green Hills, Distant Peaks & Mt. Fuji stay vivid & clear!
    this.scene.fog = new THREE.Fog(0xdbeafe, 138, 345);

    const skyDome = createSkyShaderDome({
      radius: 310,
      zenithColor: 0x1d4ed8,
      midColor: 0x60a5fa,
      horizonColor: 0xfff0f5,
      sunColor: 0xfffef0,
      sunGlowColor: 0xfde68a,
      sunDirection: new THREE.Vector3(-0.46, 0.48, -0.75),
      sunSize: 0.032,
      sunGlowPower: 7.5,
      sunIntensity: 0.96,
      showSun: true,
    });
    this.skyDomeMesh = skyDome.mesh;
    this.skyUniforms = skyDome.uniforms;
    this.skyFlareSprite = skyDome.flareSprite;
    this.group.add(skyDome.mesh);

    const hemi = new THREE.HemisphereLight(0xfff5f8, 0x3b6e5c, 1.15);
    this.group.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7e6, 2.18);
    sun.position.set(-15, 18, -12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 54;
    sun.shadow.camera.left = -16;
    sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 17;
    sun.shadow.camera.bottom = -17;
    sun.shadow.bias = -0.0005;
    this.group.add(sun);
  }

  _buildMintBlueCourt() {
    // Sunlit lakeside cherry-blossom park lawn terminating cleanly at the lakeshore promenade (z = -38.5)!
    const parkGrass = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 128),
      new THREE.MeshLambertMaterial({ map: getLushLawnTexture(32, 18) })
    );
    parkGrass.rotation.x = -Math.PI / 2;
    parkGrass.position.set(0, -0.04, 25.5);
    this.group.add(parkGrass);

    // Refreshing Light Sky-Blue Outer Apron + Fallen Pink Sakura Petal Carpet
    const blueApronMat = createCelMaterial({
      map: createSpringHardCourtTexture('#74c2e1', true),
      bands: 2,
      shadowTint: 0x2d6685,
      highlightBoost: 1.1,
      specStrength: 0.12,
    });
    const apron = new THREE.Mesh(new THREE.BoxGeometry(24, 0.04, 32), blueApronMat);
    apron.position.y = -0.022;
    apron.receiveShadow = true;
    this.group.add(apron);

    // Crisp Mint-Green Outdoor Hard-Court Playing Surface
    const mintCourtMat = createCelMaterial({
      map: createSpringHardCourtTexture('#48bb96', false),
      bands: 3,
      shadowTint: 0x1d6352,
      highlightBoost: 1.14,
      specStrength: 0.15,
    });
    const courtSlab = new THREE.Mesh(
      new THREE.BoxGeometry(COURT.WIDTH + 0.14, 0.036, COURT.LENGTH + 0.14),
      mintCourtMat
    );
    courtSlab.position.y = -0.014;
    courtSlab.receiveShadow = true;
    addInvertedHullOutline(courtSlab, { color: 0x0f2e28, thickness: 0.022, distanceScale: 0.001 });
    this.group.add(courtSlab);

    addStandardCourtLines(this.group, 0xffffff, 0.078, 0.008);

    // Soft Pink Fallen Sakura Petal Drifts hugging the court corners
    const driftMat = new THREE.MeshBasicMaterial({
      color: 0xfbcfe8,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    [
      [-9.4, -12.2, 4.5, 3.2],
      [9.4, -11.5, 4.2, 3.6],
      [-9.8, 3.5, 3.6, 5.4],
      [9.6, 8.2, 4.0, 4.2],
      [0, -14.4, 8.5, 2.2],
    ].forEach(([dx, dz, dw, dl]) => {
      const patch = new THREE.Mesh(new THREE.CircleGeometry(1, 14), driftMat);
      patch.rotation.x = -Math.PI / 2;
      patch.scale.set(dw, dl, 1);
      patch.position.set(dx, 0.003, dz);
      this.group.add(patch);
    });
  }

  _buildSakuraGroveAndScenicBackdrop() {
    // Low Japanese Park Stone Garden Curb + Cheerful Yellow-White Spring Daffodil Flowerbeds (inspired by reference photo!)
    const stoneMat = createCelMaterial({ color: 0xd6d3d1, bands: 2, shadowTint: 0x64748b });
    const woodMat = createCelMaterial({ color: 0xb46936, bands: 2, shadowTint: 0x5c3216 });
    const daffodilMat = createCelMaterial({ map: createDaffodilBorderTexture(), bands: 2, shadowTint: 0x3f6212 });

    [-12.2, 12.2].forEach((x) => {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.45, 32.4), stoneMat);
      curb.position.set(x, 0.225, 0);
      this.group.add(curb);

      // Spring yellow-white daffodil strip right outside the low stone wall!
      const strip = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.36, 30), daffodilMat);
      strip.position.set(x + (x < 0 ? -1.45 : 1.45), 0.16, 0);
      this.group.add(strip);
    });
    [-16.2, 16.2].forEach((z) => {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(24.8, 0.45, 0.38), stoneMat);
      curb.position.set(0, 0.225, z);
      this.group.add(curb);
    });
    const farFlowerbed = new THREE.Mesh(new THREE.BoxGeometry(26, 0.36, 2.6), daffodilMat);
    farFlowerbed.position.set(0, 0.16, -17.8);
    this.group.add(farFlowerbed);

    // Japanese schoolyard benches along sidelines
    [-4.5, 4.5].forEach((bz) => {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.46, 3.8), woodMat);
      bench.position.set(8.6, 0.23, bz);
      this.group.add(bench);
    });

    // === 14 Photo-Faithful Wide-Spreading & Weeping Sakura Trees Ringing All 4 Sides! ===
    // Alternating Pale Blush-White Somei-Yoshino & Rosy-Pink Weeping Sakura just like the reference photo!
    const barkMat = createCelMaterial({ color: 0x42302a, bands: 2, shadowTint: 0x1d1411, rimStrength: 0.16 });
    const blossomBuckets = { blush: [], rosy: [] };

    // Lush, wider, slightly denser Cherry-Blossom Park Grove (40 trees!) framing the court, picnic lawn & lakeside Mt. Fuji vista!
    // Leaves a clean scenic frame right down the center (x ~ -11..+11 at the lakeshore) so Mt. Fuji & Lake shine like Photo #1!
    const treeSpecs = [
      // Court-edge framing sakura trees
      [-15.8, -14.2, 1.24, 'rosy_pink'],
      [-16.4, -4.8, 1.22, 'blush_white'],
      [-16.2, 4.4, 1.20, 'rosy_pink'],
      [-15.8, 13.5, 1.18, 'blush_white'],
      [15.8, -13.6, 1.24, 'blush_white'],
      [16.4, -4.2, 1.25, 'rosy_pink'],
      [16.2, 5.0, 1.20, 'blush_white'],
      [15.8, 13.8, 1.18, 'rosy_pink'],
      [-11.8, -21.2, 1.30, 'rosy_pink'],
      [11.8, -21.0, 1.28, 'blush_white'],
      // Mid-park picnic grove (left & right wings — slightly denser hanami atmosphere!)
      [-23.2, -23.5, 1.32, 'blush_white'],
      [-23.8, -13.8, 1.28, 'rosy_pink'],
      [-24.2, -4.0, 1.28, 'blush_white'],
      [-23.5, 6.2, 1.24, 'rosy_pink'],
      [-22.8, 16.0, 1.22, 'blush_white'],
      [23.0, -22.5, 1.32, 'rosy_pink'],
      [23.8, -12.8, 1.28, 'blush_white'],
      [24.2, -2.8, 1.28, 'rosy_pink'],
      [23.4, 7.2, 1.24, 'blush_white'],
      [22.6, 16.5, 1.22, 'rosy_pink'],
      // Lakeside cherry-blossom promenade framing Lake Kawaguchiko & Mt. Fuji (Photo #1 & #2!)
      [-15.5, -31.8, 1.34, 'blush_white'],
      [-25.5, -33.2, 1.32, 'rosy_pink'],
      [-35.2, -32.8, 1.30, 'blush_white'],
      [-45.0, -33.5, 1.28, 'rosy_pink'],
      [15.2, -31.5, 1.34, 'rosy_pink'],
      [24.5, -34.2, 1.30, 'blush_white'],
      [38.5, -33.0, 1.30, 'rosy_pink'],
      [48.0, -33.6, 1.28, 'blush_white'],
      // Wide outer park meadow sakura trees continuing outward across the grassy park
      [-33.5, -20.5, 1.28, 'rosy_pink'],
      [-34.8, -8.5, 1.26, 'blush_white'],
      [-33.8, 3.8, 1.24, 'rosy_pink'],
      [-32.5, 16.5, 1.22, 'blush_white'],
      [33.5, -18.5, 1.28, 'blush_white'],
      [35.0, -6.5, 1.26, 'rosy_pink'],
      [34.2, 5.8, 1.24, 'blush_white'],
      [33.0, 18.0, 1.22, 'rosy_pink'],
      // Rear (+Z) cherry-blossom park trees
      [-12.5, 22.8, 1.22, 'blush_white'],
      [-3.5, 23.5, 1.20, 'rosy_pink'],
      [6.5, 23.2, 1.22, 'blush_white'],
      [15.5, 22.5, 1.20, 'rosy_pink'],
    ];
    this.treeCanopies = treeSpecs.map(([tx, tz, sc]) => ({ x: tx, z: tz, radius: 3.4 * sc, minY: 3.8 * sc, maxY: 7.4 * sc }));
    treeSpecs.forEach(([tx, tz, sc, variant]) => {
      const t = buildPhotoAccurateSakuraTree(tx, tz, sc, Math.random() * Math.PI * 2, variant, barkMat, blossomBuckets);
      this.group.add(t);
    });

    // Build 2 High-Performance Crossed-Card InstancedMeshes for ALL lacy sakura blossom clusters!
    // Each blossom cluster = 2 perpendicular alpha-cutout planes so it looks airy & volumetric from every 3D angle!
    const buildCrossedSprayGeometry = () => {
      const p1 = new THREE.PlaneGeometry(1, 1);
      const p2 = new THREE.PlaneGeometry(1, 1);
      p2.rotateY(Math.PI * 0.5);
      const p3 = new THREE.PlaneGeometry(1, 1);
      p3.rotateX(Math.PI * 0.34);

      const geos = [p1, p2, p3];
      const positions = [];
      const normals = [];
      const uvs = [];
      const indices = [];
      let vOff = 0;
      geos.forEach((g) => {
        const p = g.attributes.position;
        const n = g.attributes.normal;
        const u = g.attributes.uv;
        for (let i = 0; i < p.count; i++) {
          positions.push(p.getX(i), p.getY(i), p.getZ(i));
          normals.push(n.getX(i), n.getY(i), n.getZ(i));
          uvs.push(u.getX(i), u.getY(i));
        }
        const idx = g.index;
        for (let i = 0; i < idx.count; i++) {
          indices.push(idx.getX(i) + vOff);
        }
        vOff += p.count;
      });
      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      merged.setIndex(indices);
      return merged;
    };

    const sprayGeo = buildCrossedSprayGeometry();
    const mountBlossomLayer = (items, variant) => {
      if (!items.length) return;
      const mat = new THREE.MeshLambertMaterial({
        map: createSakuraBlossomSprayTexture(variant),
        alphaTest: 0.22,
        side: THREE.DoubleSide,
        emissive: variant === 'rosy_pink' ? 0x6b2142 : 0x6e4759,
        emissiveIntensity: 0.26,
      });
      const im = new THREE.InstancedMesh(sprayGeo, mat, items.length);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      const dummy = this._dummy;
      items.forEach((it, idx) => {
        dummy.position.copy(it.pos);
        dummy.rotation.set(it.tilt, it.rotY, it.tilt * 0.6);
        dummy.scale.setScalar(it.size);
        dummy.updateMatrix();
        im.setMatrixAt(idx, dummy.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      this.group.add(im);
      this.blossomLayers.push({ mesh: im, items });
    };

    mountBlossomLayer(blossomBuckets.blush, 'blush_white');
    mountBlossomLayer(blossomBuckets.rosy, 'rosy_pink');

    // === Photo #1 Mt. Fuji + Mirror Lake Kawaguchiko + Photo #2 Ground Flowers + Photo #3 Observation Tower & Viewing Deck! ===
    try {
      this._buildLakeFujiObservationDeckAndFlowers();
    } catch (err) {
      console.error('[SpringSakuraCourt] Scenic backdrop error:', err);
    }
  }

  /**
   * Iconic Kawaguchiko Sakura Lakeside Vista (Photos #1, #2 & #3):
   * 1. Mirror-calm Lake Kawaguchiko (河口湖) with shimmering inverted Mt. Fuji reflection (逆富士, pure Shader — ZERO particles!)
   * 2. Majestic Snow-Capped Mt. Fuji (富士山) rising cleanly across the far lakeshore with smooth atmospheric perspective
   * 3. 3-Tier Circular Sakura Observation Pagoda Tower (Photo #3 圓形多層觀景台) + Lakeside Wooden Viewing Deck (湖畔觀景台)
   * 4. Lush Ground Wildflowers (Photo #2 黃色油菜花＋粉白野花草叢) blooming along the lakeshore & beneath the sakura trees!
   */
  _buildLakeFujiObservationDeckAndFlowers() {
    // 1. Natural Lakeshore Gravel Promenade + Photo #2 Multi-Tone Smooth River Pebbles (湖邊鵝卵石灘!)
    const shoreStoneMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.90 });
    const pathMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.92 });
    const promenade = new THREE.Mesh(new THREE.BoxGeometry(210, 0.06, 3.2), pathMat);
    promenade.position.set(0, -0.01, -36.8);
    promenade.receiveShadow = true;
    const embankment = new THREE.Mesh(new THREE.BoxGeometry(220, 0.9, 1.8), shoreStoneMat);
    embankment.position.set(0, -0.46, -38.8);
    this.group.add(promenade, embankment);

    // Scatter ~440 organic smooth multi-tone lakeside cobblestones & river pebbles along the shore edge (Photo #2!)
    const lakePebbles = [];
    for (let i = 0; i < 440; i++) {
      const px = (Math.random() - 0.5) * 124;
      // Keep central wooden viewing deck entry clean
      if (Math.abs(px) < 6.4 && Math.random() < 0.85) continue;
      const band = Math.random();
      const pz = band < 0.65 ? -37.8 - Math.random() * 1.9 : -35.2 - Math.random() * 2.5;
      const py = pz < -38.1 ? -0.18 : 0.0;
      lakePebbles.push({
        x: px,
        y: py,
        z: pz,
        r: 0.14 + Math.pow(Math.random(), 1.4) * 0.34,
      });
    }
    createRiverPebbleBank(this.group, lakePebbles, 31);

    // 2. Vast Unbroken Mirror Lake Kawaguchiko (整片無對岸綠地的遼闊湖水＋富士山倒影 — Pure Shader, ZERO particles!)
    this.lakeUniforms = {
      uTime: { value: 0 },
      uWaveAmp: { value: 0.25 },
      uSkyTop: { value: new THREE.Color(0x3b82f6) },
      uSkyHorizon: { value: new THREE.Color(0xc7e2ff) },
      uDeepWater: { value: new THREE.Color(0x1d4e89) },
      uFujiBlue: { value: new THREE.Color(0x5273a1) },
      uFujiSnow: { value: new THREE.Color(0xf8fbff) },
      uSunColor: { value: new THREE.Color(0xfffbeb) },
    };
    const lakeMat = new THREE.ShaderMaterial({
      uniforms: this.lakeUniforms,
      side: THREE.FrontSide,
      fog: false, // IMPORTANT: ShaderMaterial without UniformsLib.fog MUST keep fog:false (horizon haze blended in shader!)
      vertexShader: `
        uniform float uTime;
        uniform float uWaveAmp;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float ripple = sin(wp.x * 0.28 + uTime * 1.1) * 0.025 + cos(wp.z * 0.40 - uTime * 1.4) * 0.02;
          wp.y += ripple * uWaveAmp;
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uWaveAmp;
        uniform vec3 uSkyTop;
        uniform vec3 uSkyHorizon;
        uniform vec3 uDeepWater;
        uniform vec3 uFujiBlue;
        uniform vec3 uFujiSnow;
        uniform vec3 uSunColor;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          // Gentle horizontal mirror-lake water shimmer
          float rip = sin(vWorldPos.z * 1.45 - uTime * 2.0 + sin(vWorldPos.x * 0.22) * 2.0) * 0.5 + 0.5;
          float rip2 = cos(vWorldPos.z * 2.8 + vWorldPos.x * 0.16 + uTime * 1.5) * 0.5 + 0.5;
          float shimmer = (rip * 0.6 + rip2 * 0.4) * (0.4 + uWaveAmp * 0.55);

          // Endless mirror sky gradient across the entire lake surface all the way to the horizon
          float distT = clamp((-vWorldPos.z - 38.0) / 185.0, 0.0, 1.0);
          vec3 waterCol = mix(uDeepWater, uSkyTop, 0.42 + distT * 0.34);
          waterCol = mix(waterCol, uSkyHorizon, pow(distT, 1.25) * 0.68);

          // Graceful Shimmering Inverted Mt. Fuji Reflection (逆富士倒影 — stretches cleanly across open lake!)
          float rx = (vWorldPos.x + (rip - 0.5) * (1.4 + uWaveAmp * 2.6)) / 66.0;
          float rz = clamp((-vWorldPos.z - 48.0) / 96.0, 0.0, 1.0); // 1 = base near Mt. Fuji, 0 = inverted peak near shore!
          float absX = abs(rx);
          float coneEdge = pow(max(0.0, 1.0 - absX), 1.42);
          float peakTipZ = 1.0 - coneEdge * 0.88;
          float insideFuji = smoothstep(peakTipZ - 0.04, peakTipZ + 0.03, rz) * step(absX, 1.0) * smoothstep(1.02, 0.92, rz);

          if (insideFuji > 0.01) {
            float snowZone = smoothstep(peakTipZ + 0.28, peakTipZ + 0.06, rz);
            vec3 reflCol = mix(uFujiBlue, uFujiSnow, snowZone * 0.90);
            float streak = 0.62 + 0.28 * sin(vWorldPos.z * 2.6 + uTime * 1.8);
            waterCol = mix(waterCol, reflCol, insideFuji * 0.54 * streak);
          }

          // Delicate sunlit water glint + smooth far-horizon sky blend
          waterCol += uSunColor * pow(shimmer, 4.0) * 0.10;
          float edgeFade = smoothstep(0.68, 1.0, distT) * 0.65;
          waterCol = mix(waterCol, uSkyHorizon, edgeFade);
          gl_FragColor = vec4(waterCol, 1.0);
        }
      `,
    });
    const lakeGeo = new THREE.PlaneGeometry(520, 236, 88, 56);
    lakeGeo.rotateX(-Math.PI / 2);
    const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
    lakeMesh.position.set(0, -0.36, -156); // Spans z = -38 .. -274: 100% continuous lake water, ZERO opposite green strip!
    this.group.add(lakeMesh);

    // 3. Majestic Snow-Capped Mt. Fuji (富士山 — Photo #1!)
    // Sculpted iconic symmetrical concave volcanic cone with radial snow streaks & crisp summit crater rim!
    const fujiRadSegs = 80;
    const fujiHSegs = 28;
    const fujiBaseR = 86;
    const fujiHeight = 56;
    const fujiPos = [];
    const fujiCol = [];
    const fujiIdx = [];

    const colFujiFoot = new THREE.Color(0x6e8cb4);   // Airy misty blue-gray base
    const colFujiSlope = new THREE.Color(0x4f72a3);  // Iconic Kawaguchiko cobalt-indigo slope
    const colFujiSnow = new THREE.Color(0xf8fbff);   // Crisp sunlit snow crown
    const colFujiSnowShade = new THREE.Color(0xd6e6f8);
    const tmpC = new THREE.Color();

    for (let ih = 0; ih <= fujiHSegs; ih++) {
      const th = ih / fujiHSegs; // 0 = broad foot, 1 = flat volcanic crater rim
      // Authentic sweeping concave Mt. Fuji profile: wide sweeping skirts curving steeply to a subtle flat summit!
      const r = fujiBaseR * Math.pow(1.0 - th * 0.905, 1.38);
      const yBase = -1.2 + Math.pow(th, 0.88) * fujiHeight;

      for (let ia = 0; ia <= fujiRadSegs; ia++) {
        const ang = (ia / fujiRadSegs) * Math.PI * 2;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        // Subtle radial volcanic ridges/flutes (very gentle so silhouette stays unmistakably Mt. Fuji!)
        const radialRidge =
          (Math.sin(ang * 14.0) * 0.55 + Math.cos(ang * 23.0 + 0.8) * 0.35) * Math.sin(th * Math.PI);
        const x = cosA * (r + radialRidge * 0.8);
        const z = sinA * (r * 0.72 + radialRidge * 0.6);
        const craterDip = th > 0.96 ? (th - 0.96) * 2.5 * Math.sin(ang * 3.0) : 0;
        const y = yBase + craterDip;
        fujiPos.push(x, y, z);

        // Jagged natural snowline with long radial snow-filled gullies streaming down the flanks (Photo #1!)
        const snowFinger =
          Math.sin(ang * 11.0 + 0.5) * 0.075 +
          Math.cos(ang * 19.0 - 1.2) * 0.045 +
          Math.sin(ang * 29.0) * 0.025;
        const snowLine = 0.58 + snowFinger;
        const snowMix = THREE.MathUtils.smoothstep(th, snowLine - 0.055, snowLine + 0.055);

        tmpC.copy(colFujiFoot).lerp(colFujiSlope, THREE.MathUtils.smoothstep(th, 0.05, 0.52));
        // Slight sunlit warm-white vs cool blue-white snow shading across left/right faces
        const sunSide = THREE.MathUtils.clamp(-cosA * 0.5 + 0.5, 0, 1);
        const snowTone = colFujiSnowShade.clone().lerp(colFujiSnow, 0.45 + sunSide * 0.55);
        tmpC.lerp(snowTone, snowMix);
        fujiCol.push(tmpC.r, tmpC.g, tmpC.b);
      }
    }

    const fRow = fujiRadSegs + 1;
    for (let ih = 0; ih < fujiHSegs; ih++) {
      for (let ia = 0; ia < fujiRadSegs; ia++) {
        const a = ih * fRow + ia;
        const b = a + 1;
        const c = a + fRow;
        const d = c + 1;
        // Outward-facing normal winding!
        fujiIdx.push(a, c, b);
        fujiIdx.push(b, c, d);
      }
    }

    const fujiGeo = new THREE.BufferGeometry();
    fujiGeo.setAttribute('position', new THREE.Float32BufferAttribute(fujiPos, 3));
    fujiGeo.setAttribute('color', new THREE.Float32BufferAttribute(fujiCol, 3));
    fujiGeo.setIndex(fujiIdx);
    fujiGeo.computeVertexNormals();

    const fujiMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.0,
      emissive: new THREE.Color(0x283a54),
      emissiveIntensity: 0.22,
      fog: true,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
    });
    const fujiMesh = new THREE.Mesh(fujiGeo, fujiMat);
    fujiMesh.position.set(0, 0, -160);
    this.group.add(fujiMesh);

    // === Dual-Layer Enveloping Spring Mountain Ranges (中景嫩綠丘陵 r=65..95 + 遠景晴空主峰 r=120..160!) ===
    // Opposite green shore & far towns intentionally omitted so the lake water stretches cleanly straight to Mt. Fuji!
    const midSpringHills = createAtmosphericHillsRing({
      innerRadius: 65,
      outerRadius: 95,
      baseHeight: 20.5,
      northBoost: 2.0,
      heightVariance: 1.45,
      northCutoutWidth: 1.25, // Wide unobstructed open lake & Mt. Fuji framing corridor!
      footColor: 0x4d7c0f,
      midColor: 0x5c8f16,
      peakColor: 0x65a30d,
      hazeEmissive: 0x1f3610,
      hazeEmissiveIntensity: 0.18,
      phaseOffset: 0.75,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    this.group.add(midSpringHills);

    // Layer 2: Distant soaring main mountain peaks (r = 120..160m, 35~55m tall, soft sky misty blue-gray #64748b)
    // Staggered phase behind Layer 1 so there is ZERO geometric overlap and grand depth flanking Mt. Fuji!
    const farSpringPeaks = createAtmosphericHillsRing({
      innerRadius: 120,
      outerRadius: 162,
      baseHeight: 42.0,
      northBoost: 6.0,
      heightVariance: 2.15,
      northCutoutWidth: 0.92, // Wide open mirror lake framing Mt. Fuji on both sides!
      footColor: 0x5c7288,
      midColor: 0x64748b,
      peakColor: 0x7d92ab,
      hazeEmissive: 0x263448,
      hazeEmissiveIntensity: 0.22,
      phaseOffset: 2.45,
      polygonOffsetFactor: 3,
      polygonOffsetUnits: 3,
    });
    this.group.add(farSpringPeaks);

    // 5. Photo #3 Reference: Iconic 3-Tier Circular Sakura Observation Pagoda Tower (圓形多層觀景台)!
    const buildCircularObservationTower = () => {
      const tower = new THREE.Group();
      const creamWallMat = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.82 });
      const goldPillarMat = new THREE.MeshStandardMaterial({ color: 0xd9a83e, roughness: 0.68 });
      const terraRoofMat = new THREE.MeshStandardMaterial({ color: 0x8c4738, roughness: 0.68 });
      const railWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 });
      const winDarkMat = new THREE.MeshStandardMaterial({ color: 0x2a3b4c, roughness: 0.4 });
      const spireMat = new THREE.MeshStandardMaterial({ color: 0x6b3a2e, roughness: 0.52, metalness: 0.2 });

      // Broad stone terrace plinth
      const base = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.8, 1.4, 24), shoreStoneMat);
      base.position.y = 0.7;
      tower.add(base);

      // 3 Stacked Circular Observation Tiers with White Balustrades, Arched Windows & Conical Red-Brown Roofs!
      const tiers = [
        { y: 1.4, rBody: 6.4, hBody: 4.0, rBalc: 7.4, rRoof: 8.6, hRoof: 2.3 },
        { y: 7.4, rBody: 5.2, hBody: 3.6, rBalc: 6.2, rRoof: 7.2, hRoof: 2.2 },
        { y: 13.0, rBody: 4.1, hBody: 3.4, rBalc: 4.9, rRoof: 6.2, hRoof: 4.6 },
      ];

      tiers.forEach((tr, idx) => {
        // Circular drum wall
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(tr.rBody, tr.rBody, tr.hBody, 20), creamWallMat);
        drum.position.y = tr.y + tr.hBody * 0.5;
        tower.add(drum);

        // Ring of golden pillars & dark arched viewing windows around the entire cylinder
        const nCols = 12;
        for (let i = 0; i < nCols; i++) {
          const a = (i / nCols) * Math.PI * 2;
          const px = Math.cos(a) * (tr.rBody + 0.08);
          const pz = Math.sin(a) * (tr.rBody + 0.08);
          const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, tr.hBody, 8), goldPillarMat);
          pillar.position.set(px, tr.y + tr.hBody * 0.5, pz);
          tower.add(pillar);

          // Viewing window midway between pillars
          const wa = a + Math.PI / nCols;
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.95, tr.hBody * 0.56, 0.18), winDarkMat);
          win.position.set(Math.cos(wa) * tr.rBody, tr.y + tr.hBody * 0.54, Math.sin(wa) * tr.rBody);
          win.rotation.y = -wa + Math.PI / 2;
          tower.add(win);
        }

        // White circular observation balcony slab & railing ring!
        const balcSlab = new THREE.Mesh(new THREE.CylinderGeometry(tr.rBalc, tr.rBalc, 0.28, 24), railWhiteMat);
        balcSlab.position.y = tr.y + 0.14;
        const balcRail = new THREE.Mesh(
          new THREE.CylinderGeometry(tr.rBalc - 0.1, tr.rBalc - 0.1, 0.92, 24, 1, true),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8, side: THREE.DoubleSide })
        );
        balcRail.position.y = tr.y + 0.65;
        tower.add(balcSlab, balcRail);

        // Sweeping Terracotta-Crimson Conical Tile Roof (tall curved spire cone on top tier like Photo #3!)
        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(tr.rRoof, tr.hRoof, 24),
          terraRoofMat
        );
        roof.position.y = tr.y + tr.hBody + tr.hRoof * 0.45;
        tower.add(roof);

        if (idx === 2) {
          // Iconic tall central finial spire crowning the observation tower (Photo #3!)
          const finialBase = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.95, 1.4, 12), spireMat);
          finialBase.position.y = tr.y + tr.hBody + tr.hRoof * 0.85;
          const finialNeedle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.36, 2.8, 10), spireMat);
          finialNeedle.position.y = tr.y + tr.hBody + tr.hRoof * 0.85 + 1.9;
          tower.add(finialBase, finialNeedle);
        }
      });

      return tower;
    };

    const obsTower = buildCircularObservationTower();
    obsTower.position.set(30.5, 0, -29.5);
    this.group.add(obsTower);

    // 6. Lakeside Wooden Mt. Fuji Viewing Deck Platform (湖畔木造觀景台) projecting over the mirror lake!
    const deckWoodMat = new THREE.MeshStandardMaterial({ color: 0x9c6638, roughness: 0.84 });
    const deckPostMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.88 });
    const viewingDeck = new THREE.Group();
    viewingDeck.position.set(0, 0, -39.2);

    const deckPlatform = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.32, 5.2), deckWoodMat);
    deckPlatform.position.set(0, 0.42, 0);
    deckPlatform.receiveShadow = true;
    viewingDeck.add(deckPlatform);

    // Timber pilings anchoring the viewing deck cleanly into the lake bed
    [-5.2, -1.8, 1.8, 5.2].forEach((px) => {
      [-2.1, 2.1].forEach((pz) => {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.4, 8), deckPostMat);
        piling.position.set(px, -0.25, pz);
        viewingDeck.add(piling);
      });
    });

    // Perimeter wooden viewing railings along the front lake edge & sides
    const frontRailTop = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.10, 0.12), deckPostMat);
    frontRailTop.position.set(0, 1.52, -2.5);
    const frontRailMid = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.08, 0.08), deckPostMat);
    frontRailMid.position.set(0, 1.05, -2.5);
    viewingDeck.add(frontRailTop, frontRailMid);
    for (let rx = -5.5; rx <= 5.51; rx += 1.83) {
      const rp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.08, 0.12), deckPostMat);
      rp.position.set(rx, 1.02, -2.5);
      viewingDeck.add(rp);
    }
    [-5.7, 5.7].forEach((sx) => {
      const sideTop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 5.0), deckPostMat);
      sideTop.position.set(sx, 1.52, 0);
      viewingDeck.add(sideTop);
    });

    // Two coin-operated sightseeing binocular stands pointed directly at Mt. Fuji!
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4, metalness: 0.65 });
    [-2.4, 2.4].forEach((bx) => {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.35, 8), metalMat);
      stand.position.set(bx, 1.25, -2.05);
      const bino = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.36), metalMat);
      bino.position.set(bx, 1.94, -2.08);
      viewingDeck.add(stand, bino);
    });
    this.group.add(viewingDeck);

    // 7. Photo #2 Reference: Ground Wildflowers (地板上的花 — Golden Rapeseed/Canola + Pink & White Spring Blooms!)
    const dummy = this._dummy;
    const stemGeo = new THREE.CylinderGeometry(0.018, 0.024, 0.36, 5);
    const stemMat = new THREE.MeshLambertMaterial({ color: 0x4d7c2c });
    const bloomGeo = new THREE.DodecahedronGeometry(0.095, 0);
    const bloomMat = new THREE.MeshLambertMaterial({ color: 0xffffff });

    // Generate ~720 lush wildflower tufts clustering along the lakeside bank (Photo #2!), lawn borders & beneath sakura trees!
    const flowerPositions = [];
    const flowerPalette = [0xfacc15, 0xfde047, 0xfef08a, 0xf9a8d4, 0xffffff, 0xfb7185];
    const tmpCol = new THREE.Color();

    // A. Dense bright yellow canola / rapeseed border right along the lakeside promenade (Photo #2 signature!)
    for (let i = 0; i < 340; i++) {
      const fx = (Math.random() - 0.5) * 96;
      // Keep central wooden viewing deck entry clean
      if (Math.abs(fx) < 6.4 && Math.random() < 0.7) continue;
      const fz = -34.2 - Math.random() * 3.8;
      flowerPositions.push({ x: fx, z: fz, sc: 0.8 + Math.random() * 0.75, colHex: flowerPalette[i % 3] });
    }
    // B. Scattered colorful spring wildflowers (yellow, pink, white) carpeting the park lawn & beneath sakura trees!
    for (let i = 0; i < 420; i++) {
      const fx = (Math.random() - 0.5) * 76;
      const fz = -34 + Math.random() * 62;
      // Strictly stay outside the playable court & apron!
      if (Math.abs(fx) < 12.6 && Math.abs(fz) < 16.4) continue;
      flowerPositions.push({
        x: fx,
        z: fz,
        sc: 0.65 + Math.random() * 0.7,
        colHex: flowerPalette[i % flowerPalette.length],
      });
    }

    const fCount = flowerPositions.length;
    if (fCount > 0) {
      const stemsIm = new THREE.InstancedMesh(stemGeo, stemMat, fCount);
      const bloomsIm = new THREE.InstancedMesh(bloomGeo, bloomMat, fCount);
      stemsIm.frustumCulled = false;
      bloomsIm.frustumCulled = false;

      flowerPositions.forEach((fp, i) => {
        const h = 0.22 + fp.sc * 0.22;
        dummy.position.set(fp.x, h * 0.45, fp.z);
        dummy.rotation.set((Math.random() - 0.5) * 0.22, Math.random() * 6.28, (Math.random() - 0.5) * 0.22);
        dummy.scale.set(fp.sc, fp.sc, fp.sc);
        dummy.updateMatrix();
        stemsIm.setMatrixAt(i, dummy.matrix);

        dummy.position.set(fp.x, h * 0.92, fp.z);
        dummy.scale.set(fp.sc * 1.15, fp.sc * 0.82, fp.sc * 1.15);
        dummy.updateMatrix();
        bloomsIm.setMatrixAt(i, dummy.matrix);
        tmpCol.setHex(fp.colHex);
        bloomsIm.setColorAt(i, tmpCol);
      });
      stemsIm.instanceMatrix.needsUpdate = true;
      bloomsIm.instanceMatrix.needsUpdate = true;
      if (bloomsIm.instanceColor) bloomsIm.instanceColor.needsUpdate = true;
      this.group.add(stemsIm, bloomsIm);
    }
  }

  /**
   * Japanese High School Campus Architecture, Chain-Link Fence, Club Shed, Glowing Vending Machines,
   * Student Bike Shelter, Flagstone Walkways, Tournament Sideline Props & Foothill Woodland!
   * Strictly separated Y elevations (walkways y=0.012, grass y=-0.04) -> ZERO Z-fighting!
   */
  _buildJapaneseCampusBuildingsAndWalkways() {
    // 1. Procedural School Window Facade & Flagstone Walkway Textures
    const createSchoolWindowFacade = (cols = 10, rows = 3) => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#f3efe6'; // Classic Japanese cream-white school stucco
      ctx.fillRect(0, 0, 512, 256);
      const cw = 512 / cols;
      const ch = 256 / rows;
      for (let r = 0; r < rows; r++) {
        // Horizontal concrete spandrel band
        ctx.fillStyle = '#d6d1c6';
        ctx.fillRect(0, r * ch + ch - 8, 512, 8);
        for (let col = 0; col < cols; col++) {
          const wx = col * cw + 6;
          const wy = r * ch + 14;
          const ww = cw - 12;
          const wh = ch - 30;
          ctx.fillStyle = '#334155';
          ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
          ctx.fillStyle = '#5c7d9c';
          ctx.fillRect(wx, wy, ww, wh);
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fillRect(wx + 2, wy + 2, ww * 0.45, wh * 0.38);
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
        }
      }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };

    const createParkStoneWalkwayTex = () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#8b867d';
      ctx.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 4; r++) {
        for (let col = 0; col < 4; col++) {
          ctx.fillStyle = (r + col) % 2 === 0 ? '#cbc6bc' : '#bfbab0';
          ctx.fillRect(col * 64 + 3, r * 64 + 3, 58, 58);
        }
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(2, 16);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };

    // === A. Classic Japanese High School Building / Gym Annex (West Side behind Sakura Trees: x = -47, z = 4) ===
    const schoolGroup = new THREE.Group();
    schoolGroup.position.set(-47.5, 0, 4.0);
    schoolGroup.rotation.y = Math.PI * 0.5; // Main window facade faces +X directly toward the volleyball court!

    const creamWallMat = new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.86 });
    const facadeMat = new THREE.MeshStandardMaterial({ map: createSchoolWindowFacade(10, 3), roughness: 0.80 });
    const slateRoofMat = new THREE.MeshStandardMaterial({ color: 0x334e6e, roughness: 0.72, metalness: 0.12 });
    const concreteApronMat = new THREE.MeshStandardMaterial({ color: 0xc8c5bd, roughness: 0.90 });
    const metalTankMat = new THREE.MeshStandardMaterial({ color: 0xdbe3ec, roughness: 0.45, metalness: 0.55 });
    const glassDoorMat = new THREE.MeshStandardMaterial({ color: 0x2a4054, roughness: 0.35, metalness: 0.25 });

    // Ground concrete school entry apron (top cleanly at y = 0.02!)
    const schoolPad = new THREE.Mesh(new THREE.BoxGeometry(34.0, 0.04, 17.0), concreteApronMat);
    schoolPad.position.set(0, 0.00, 1.5);
    schoolPad.receiveShadow = true;
    schoolGroup.add(schoolPad);

    // 3-story Japanese classroom wing (30m long x 11.4m tall x 11.5m deep)
    const schoolBody = new THREE.Mesh(
      new THREE.BoxGeometry(30.0, 11.4, 11.5),
      [creamWallMat, creamWallMat, creamWallMat, creamWallMat, facadeMat, facadeMat]
    );
    schoolBody.position.set(0, 5.72, 0);
    schoolBody.castShadow = true;
    schoolBody.receiveShadow = true;
    schoolGroup.add(schoolBody);

    // Iconic Japanese Blue-Slate Pitched Hipped Roof (斜屋頂)
    const pitchedRoof = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 11.4, 3.6, 4), slateRoofMat);
    pitchedRoof.rotation.y = Math.PI / 4;
    pitchedRoof.scale.set(2.05, 1.0, 0.88);
    pitchedRoof.position.set(0, 11.4 + 1.75, 0);
    schoolGroup.add(pitchedRoof);

    // Rooftop Stairwell Penthouse & Classic Silver Cylindrical Water Tower (屋頂水塔!)
    const penthouse = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.8, 4.4), creamWallMat);
    penthouse.position.set(-7.5, 13.8, -1.2);
    const waterTank = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 2.8, 14), metalTankMat);
    waterTank.position.set(7.8, 14.8, -0.5);
    const tankStand = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 1.4, 8), slateRoofMat);
    tankStand.position.set(7.8, 12.9, -0.5);
    schoolGroup.add(penthouse, waterTank, tankStand);

    // Front School Entry Portico Awning & Clock Face
    const portico = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.35, 2.8), slateRoofMat);
    portico.position.set(0, 3.45, 7.0);
    [-2.8, 2.8].forEach((px) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.4, 0.32), creamWallMat);
      col.position.set(px, 1.72, 8.1);
      schoolGroup.add(col);
    });
    const entryDoor = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.9, 0.16), glassDoorMat);
    entryDoor.position.set(0, 1.5, 5.82);
    const schoolClock = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 18), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
    schoolClock.rotation.x = Math.PI / 2;
    schoolClock.position.set(0, 10.6, 5.82);
    schoolGroup.add(portico, entryDoor, schoolClock);

    this.group.add(schoolGroup);

    // === B. East Side Campus Zone: Chain-Link Fence + Club Equipment Shed + Glowing Vending Machines + Bike Shelter! ===
    const fencePostMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.65, metalness: 0.3 });
    const chainMat = new THREE.MeshStandardMaterial({
      map: createChainLinkTexture(14, 3),
      color: 0x10b981,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      roughness: 0.6,
    });

    // Helper: Build clean Blue-Green Chain-Link School Fence Run (鐵絲網圍籬)
    const buildFenceRun = (x1, z1, x2, z2, height = 3.2) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const yaw = Math.atan2(x2 - x1, z2 - z1);
      const fg = new THREE.Group();
      fg.position.set((x1 + x2) * 0.5, 0, (z1 + z2) * 0.5);
      fg.rotation.y = yaw;
      const meshPanel = new THREE.Mesh(new THREE.PlaneGeometry(len, height - 0.18), chainMat);
      meshPanel.rotation.y = Math.PI / 2;
      meshPanel.position.y = height * 0.5 + 0.04;
      fg.add(meshPanel);
      const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, len, 6), fencePostMat);
      topRail.rotation.x = Math.PI / 2;
      topRail.position.y = height;
      fg.add(topRail);
      const numPosts = Math.max(2, Math.round(len / 4.2));
      for (let i = 0; i <= numPosts; i++) {
        const pz = -len * 0.5 + (i / numPosts) * len;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, height + 0.08, 6), fencePostMat);
        post.position.set(0, height * 0.5 + 0.04, pz);
        fg.add(post);
      }
      this.group.add(fg);
    };
    buildFenceRun(47.2, -22.0, 47.2, 29.0, 3.2);
    buildFenceRun(-32.0, 30.5, 47.2, 30.5, 3.0);

    // Club Equipment Storage Shed (社團器材室小屋 — x = 41.5, z = 14.5)
    const shed = new THREE.Group();
    shed.position.set(41.5, 0, 14.5);
    shed.rotation.y = -Math.PI * 0.5;
    const shedPad = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.04, 5.2), concreteApronMat);
    shedPad.position.y = 0.00;
    const shedBody = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.1, 4.2), creamWallMat);
    shedBody.position.y = 1.57;
    shedBody.castShadow = true;
    const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.24, 5.0), slateRoofMat);
    shedRoof.position.y = 3.28;
    shedRoof.rotation.x = 0.14;
    const shedDoor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.35, 0.14), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.65, metalness: 0.35 }));
    shedDoor.position.set(0, 1.22, 2.12);
    // Stacked gym mats & training cones tucked right beside the equipment shed
    const gymMat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 0.9), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.85 }));
    gymMat.position.set(-2.2, 0.23, 2.65);
    shed.add(shedPad, shedBody, shedRoof, shedDoor, gymMat);
    this.group.add(shed);

    // Two Glowing Japanese Drink Vending Machines (飲料自動販賣機 — x = 39.2, z = 4.0 & 5.5)
    const buildVendingMachine = (x, z, bodyHex, accentHex) => {
      const vg = new THREE.Group();
      vg.position.set(x, 0.02, z);
      vg.rotation.y = -Math.PI * 0.5;

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.12, 1.92, 0.78),
        new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.45, metalness: 0.18 })
      );
      body.position.y = 0.96;
      body.castShadow = true;
      vg.add(body);

      // Colorful backlit bottle display window (glows brightly at Night / Sunset!)
      const dispTex = (() => {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 128;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(0, 0, 128, 128);
        const drinkCols = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#06b6d4', '#ec4899'];
        for (let row = 0; row < 3; row++) {
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(4, row * 40 + 32, 120, 4);
          for (let col = 0; col < 6; col++) {
            ctx.fillStyle = drinkCols[(row * 3 + col) % drinkCols.length];
            ctx.fillRect(10 + col * 18, row * 40 + 10, 12, 22);
          }
        }
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        return t;
      })();
      const dispMat = new THREE.MeshStandardMaterial({
        map: dispTex,
        emissive: new THREE.Color(accentHex),
        emissiveIntensity: 0.35,
        roughness: 0.3,
      });
      this.vendingGlowMats.push(dispMat);
      const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.96), dispMat);
      disp.position.set(0, 1.28, 0.398);
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.08), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 }));
      slot.position.set(0, 0.42, 0.38);
      vg.add(disp, slot);
      this.group.add(vg);
    };
    buildVendingMachine(39.2, 4.0, 0xdc2626, 0xffe4b5);
    buildVendingMachine(39.2, 5.45, 0x0284c7, 0xbae6fd);

    // Student Bicycle Parking Shelter + 7 Parked Student Bicycles (學生腳踏車車棚 — x = 41.2, z = -7.0)
    const bikeShed = new THREE.Group();
    bikeShed.position.set(41.2, 0, -7.0);
    const bikePad = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.04, 12.6), concreteApronMat);
    bikePad.position.y = 0.00;
    bikeShed.add(bikePad);

    const shedSteelMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.55, metalness: 0.4 });
    const polyRoofMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.65,
      roughness: 0.35,
      side: THREE.DoubleSide,
    });
    [-5.6, -1.9, 1.9, 5.6].forEach((pz) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 2.35, 8), shedSteelMat);
      p.position.set(1.9, 1.18, pz);
      bikeShed.add(p);
    });
    const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 12.2), polyRoofMat);
    canopyRoof.position.set(0.2, 2.42, 0);
    canopyRoof.rotation.z = -0.14;
    bikeShed.add(canopyRoof);

    // 7 Stylized Student Bicycles parked neatly in a row!
    const wheelGeo = new THREE.TorusGeometry(0.32, 0.036, 6, 14);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const framePalette = [0xf8fafc, 0xef4444, 0x3b82f6, 0x10b981, 0xfacc15, 0x64748b, 0xf472b6];
    for (let i = 0; i < 7; i++) {
      const bg = new THREE.Group();
      bg.position.set(-0.2 + (i % 2) * 0.14, 0.02, -4.8 + i * 1.58);
      bg.rotation.y = (i % 3 - 1) * 0.09;
      const fMat = new THREE.MeshStandardMaterial({ color: framePalette[i % framePalette.length], roughness: 0.45, metalness: 0.35 });
      const wFront = new THREE.Mesh(wheelGeo, tireMat);
      wFront.position.set(-0.52, 0.34, 0);
      const wRear = new THREE.Mesh(wheelGeo, tireMat);
      wRear.position.set(0.52, 0.34, 0);
      const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.04, 6), fMat);
      topBar.rotation.z = Math.PI / 2;
      topBar.position.set(0, 0.62, 0);
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 6), fMat);
      fork.position.set(-0.48, 0.62, 0);
      fork.rotation.z = 0.22;
      const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.48, 6), metalTankMat);
      handlebar.rotation.x = Math.PI / 2;
      handlebar.position.set(-0.56, 0.96, 0);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.14), tireMat);
      seat.position.set(0.28, 0.76, 0);
      bg.add(wFront, wRear, topBar, fork, handlebar, seat);
      bikeShed.add(bg);
    }
    this.group.add(bikeShed);

    // === C. Continuous Flagstone Perimeter Park Walkways (石板人行步道, strictly non-overlapping & y = 0.014!) ===
    const walkMat = new THREE.MeshStandardMaterial({ map: createParkStoneWalkwayTex(), roughness: 0.90 });
    const addWalkStrip = (x, z, w, d) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.024, d), walkMat);
      m.position.set(x, 0.002, z); // Top cleanly at y = 0.014 (grass is -0.04, ZERO overlapping coplanar strips!)
      m.receiveShadow = true;
      this.group.add(m);
    };
    addWalkStrip(-15.5, -2.6, 2.8, 65.2); // West walkway (z = -35.2 .. +30.0, flush with promenade!)
    addWalkStrip(15.5, -2.6, 2.8, 65.2);  // East walkway (z = -35.2 .. +30.0, flush with promenade!)
    addWalkStrip(0, 19.2, 28.2, 2.8);     // South walkway strictly between x = -14.1 .. +14.1
    addWalkStrip(-27.2, 4.0, 20.6, 3.0);  // West connector strictly between x = -37.5 .. -16.9 (flush with school pad!)
    addWalkStrip(27.7, 4.8, 21.6, 2.8);   // East connector strictly between x = +16.9 .. +38.5 (flush with vending/bike zone!)

    // === D. Match Sideline Props (排球推車＋計分翻牌架＋選手休息遮陽棚與長椅!) ===
    createMatchSidelineProps(this.group, {
      canopyColor: 0x0284c7,
      trimColor: 0xf8fafc,
      benchWoodColor: 0xb46936,
      cartCanvasColor: 0x0369a1,
    });

    // === E. Outer Foothill Woodland (Photo #1 Broad Airy Dome Deciduous Trees + Wild Grass Bushes!) ===
    createOuterFoothillWoodlandAndBushes(this.group, {
      innerRadius: 38,
      outerRadius: 68,
      treeCount: 58,
      coniferRatio: 0.0, // 100% Photo #1 broad sunlit dome-shaped deciduous trees behind the sakura grove!
      bushCount: 280,
      tuftCount: 360,
      season: 'spring',
      northCutoutWidth: 1.25, // Keeps Lake Kawaguchiko & Mt. Fuji completely open!
      excludeZones: [
        { x: -47.5, z: 4.0, rx: 12.5, rz: 19.5 }, // School Building
        { x: 41.5, z: 14.5, rx: 6.5, rz: 5.5 },   // Equipment Shed
        { x: 41.2, z: -7.0, rx: 5.5, rz: 9.0 },   // Bicycle Shelter
        { x: 39.2, z: 4.8, rx: 3.5, rz: 4.0 },    // Vending Machines
        { x: 30.5, z: -29.5, rx: 10.5, rz: 10.5 },// Circular Observation Tower
      ],
      treeColors: [0x4c7a26, 0x5c8d2d, 0x3b6622, 0x6c9c36, 0x457025, 0x73a63c],
      bushColors: [0xffffff, 0xecfccb, 0xd9f99d, 0xf7fee7],
      tuftColors: [0xffffff, 0xecfccb, 0xd9f99d],
      seedBase: 41,
    });
  }

  /**
   * Photo #3 Reference: Cherry-Blossom Park Picnic Blankets (食物、飲料、野餐籃、賞花看排球的遊客)
   * + Animated Strolling Park Visitors Walking Beneath the Rear Sakura Trees!
   */
  _buildSakuraPicnicParkAndWalkers() {
    const createPicnicBlanketTexture = (style = 0) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d');
      const baseCols = ['#38bdf8', '#fb7185', '#fde047', '#34d399'];
      const stripeCols = ['#e0f2fe', '#ffe4e6', '#fef9c3', '#d1fae5'];
      ctx.fillStyle = baseCols[style % baseCols.length];
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = stripeCols[style % stripeCols.length];
      for (let i = 0; i < 256; i += 32) {
        ctx.globalAlpha = 0.65;
        ctx.fillRect(i, 0, 14, 256);
        ctx.fillRect(0, i, 256, 14);
      }
      ctx.globalAlpha = 1.0;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, 248, 248);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const skinPalette = [0xf7d6be, 0xf2c6a6, 0xffeadc, 0xe8bc98];
    const hairPalette = [0x1c1917, 0x3f2314, 0x5c361e, 0x1e293b];
    const outfitPalette = [0xf97316, 0x3b82f6, 0xf43f5e, 0x10b981, 0xfacc15, 0x8b5cf6, 0xf8fafc, 0x334155];
    const basketMat = new THREE.MeshStandardMaterial({ color: 0xb47b44, roughness: 0.86 });
    const bentoMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
    const cupMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
    const greenTeaMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.35 });
    const orangeJuiceMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35 });
    const pinkSnackMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.6 });
    const riceMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.7 });

    // Helper: Build a stylized seated park picnicker (watching the volleyball game!)
    const buildSeatedPicnicker = (idx, isChild = false) => {
      const g = new THREE.Group();
      const sc = isChild ? 0.68 : 0.96;
      const skinM = createCelMaterial({ color: skinPalette[idx % skinPalette.length], bands: 2 });
      const hairM = createCelMaterial({ color: hairPalette[idx % hairPalette.length], bands: 2 });
      const shirtM = createCelMaterial({ color: outfitPalette[idx % outfitPalette.length], bands: 2 });
      const pantsM = createCelMaterial({ color: idx % 2 === 0 ? 0x1e3a5f : 0x334155, bands: 2 });

      // Crossed seated legs resting on picnic mat
      [-0.14, 0.14].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.36, 4, 8), pantsM);
        leg.rotation.x = Math.PI * 0.48;
        leg.rotation.z = lx < 0 ? 0.36 : -0.36;
        leg.position.set(lx, 0.10, 0.20);
        g.add(leg);
      });

      const upper = new THREE.Group();
      upper.position.set(0, 0.16, 0);
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.34, 5, 10), shirtM);
      torso.position.y = 0.28;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), skinM);
      head.position.y = 0.62;
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hairM);
      hair.position.set(0, 0.64, -0.02);
      [-0.21, 0.21].forEach((ax) => {
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.30, 4, 8), shirtM);
        arm.position.set(ax, 0.24, 0.08);
        arm.rotation.x = -0.42;
        upper.add(arm);
      });
      upper.add(torso, head, hair);
      g.add(upper);
      g.scale.setScalar(sc);
      this.picnicSitters.push({ upper, phase: Math.random() * Math.PI * 2 });
      return g;
    };

    // Lively Hanami Picnic Park: 11 vibrant picnic blankets (~31 picnickers!) scattered across the sakura lawn & lakeshore!
    const picnicSpots = [
      { x: -20.5, z: -18.5, rotY: 0.62, style: 0, people: 3 },
      { x: -21.8, z: -8.0, rotY: 1.32, style: 2, people: 3 },
      { x: -21.5, z: 2.2, rotY: 1.56, style: 1, people: 3 },
      { x: -20.2, z: 12.8, rotY: 2.05, style: 3, people: 2 },
      { x: -17.8, z: -28.8, rotY: 0.25, style: 1, people: 3 },
      { x: -28.5, z: -29.2, rotY: 0.42, style: 0, people: 3 },
      { x: 20.4, z: -17.8, rotY: -0.68, style: 2, people: 3 },
      { x: 21.5, z: -6.5, rotY: -1.35, style: 0, people: 3 },
      { x: 21.2, z: 4.2, rotY: -1.58, style: 3, people: 2 },
      { x: 18.2, z: -28.5, rotY: -0.32, style: 1, people: 3 },
      { x: 28.8, z: -14.2, rotY: -1.15, style: 2, people: 3 },
    ];

    picnicSpots.forEach((ps, pIdx) => {
      const pg = new THREE.Group();
      pg.position.set(ps.x, 0.015, ps.z);
      pg.rotation.y = ps.rotY;

      // Colorful checkered/patterned picnic blanket
      const mat = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.025, 2.5),
        new THREE.MeshStandardMaterial({ map: createPicnicBlanketTexture(ps.style), roughness: 0.92 })
      );
      mat.receiveShadow = true;
      pg.add(mat);

      // Seated picnickers facing +Z (toward the volleyball court!)
      const seatOffsets =
        ps.people === 3
          ? [
              [-0.78, -0.58, false],
              [0.08, -0.68, true],
              [0.86, -0.50, false],
            ]
          : [
              [-0.65, -0.58, false],
              [0.65, -0.52, false],
            ];
      seatOffsets.forEach(([sx, sz, isChild], sIdx) => {
        const person = buildSeatedPicnicker(pIdx * 3 + sIdx, isChild);
        person.position.set(sx, 0.02, sz);
        pg.add(person);
      });

      // Woven Picnic Basket
      const basket = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.40), basketMat);
      basket.position.set(-0.98, 0.19, 0.56);
      pg.add(basket);

      // Open Bento Food Box with Rice & Colorful Sides!
      const bento = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 0.32), bentoMat);
      bento.position.set(0.05, 0.07, 0.25);
      const rice = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.24), riceMat);
      rice.position.set(-0.06, 0.13, 0.25);
      const foodSide = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.24), orangeJuiceMat);
      foodSide.position.set(0.14, 0.13, 0.25);
      pg.add(bento, rice, foodSide);

      // Snack Plate (pink mochi / strawberries)
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.18, 0.03, 12), cupMat);
      plate.position.set(-0.42, 0.03, 0.45);
      const snack = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), pinkSnackMat);
      snack.position.set(-0.42, 0.09, 0.45);
      pg.add(plate, snack);

      // Beverage Cups & Upright Drink Bottles (Green Tea & Orange Soda!)
      [
        [0.62, 0.48, greenTeaMat, 0.26],
        [0.84, 0.36, orangeJuiceMat, 0.22],
        [0.44, 0.62, cupMat, 0.18],
      ].forEach(([dx, dz, dMat, dh]) => {
        const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, dh, 10), dMat);
        bottle.position.set(dx, 0.02 + dh * 0.5, dz);
        pg.add(bottle);
      });

      this.group.add(pg);
    });

    // === 7 Animated Strolling Park Visitors (在櫻花樹與建築間悠閒走動的賞花遊客!) ===
    const buildWalker = (idx) => {
      const root = new THREE.Group();
      const skinM = createCelMaterial({ color: skinPalette[idx % skinPalette.length], bands: 2 });
      const hairM = createCelMaterial({ color: hairPalette[(idx + 1) % hairPalette.length], bands: 2 });
      const shirtM = createCelMaterial({ color: outfitPalette[(idx + 2) % outfitPalette.length], bands: 2 });
      const pantsM = createCelMaterial({ color: idx % 2 === 0 ? 0x334155 : 0x1e3a5f, bands: 2 });

      const leftLeg = new THREE.Group();
      leftLeg.position.set(-0.11, 0.78, 0);
      const lMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.60, 4, 8), pantsM);
      lMesh.position.y = -0.36;
      leftLeg.add(lMesh);

      const rightLeg = new THREE.Group();
      rightLeg.position.set(0.11, 0.78, 0);
      const rMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.60, 4, 8), pantsM);
      rMesh.position.y = -0.36;
      rightLeg.add(rMesh);

      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.40, 5, 10), shirtM);
      torso.position.y = 1.06;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), skinM);
      head.position.y = 1.48;
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.168, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hairM);
      hair.position.set(0, 1.50, -0.02);

      const leftArm = new THREE.Group();
      leftArm.position.set(-0.22, 1.24, 0);
      const laMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.42, 4, 8), shirtM);
      laMesh.position.y = -0.22;
      leftArm.add(laMesh);

      const rightArm = new THREE.Group();
      rightArm.position.set(0.22, 1.24, 0);
      const raMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.42, 4, 8), shirtM);
      raMesh.position.y = -0.22;
      rightArm.add(raMesh);

      root.add(leftLeg, rightLeg, torso, head, hair, leftArm, rightArm);
      root.scale.setScalar(0.92 + (idx % 3) * 0.04);
      this.group.add(root);
      return { root, leftLeg, rightLeg, leftArm, rightArm };
    };

    // 12 Animated Strolling Park Visitors + 4 Sightseers on the Lakeside Viewing Deck admiring Mt. Fuji!
    const walkRoutes = [
      { ax: -26, az: -35.8, bx: 24, bz: -35.8, speed: 1.05, phase: 0.12 },
      { ax: 22, az: -36.8, bx: -24, bz: -36.8, speed: 0.94, phase: 0.58 },
      { ax: -18, az: -24.5, bx: 18, bz: -24.5, speed: 0.98, phase: 0.34 },
      { ax: 16, az: -26.0, bx: -15, bz: -26.0, speed: 0.90, phase: 0.78 },
      { ax: -18.8, az: -15, bx: -18.8, bz: 15, speed: 0.96, phase: 0.2 },
      { ax: 18.8, az: 14, bx: 18.8, bz: -14, speed: 1.02, phase: 0.72 },
      { ax: -27.5, az: -16, bx: -27.5, bz: 14, speed: 0.88, phase: 0.35 },
      { ax: 27.5, az: 14, bx: 27.5, bz: -16, speed: 0.94, phase: 0.85 },
      { ax: -14, az: 24.5, bx: 14, bz: 24.5, speed: 0.90, phase: 0.45 },
      { ax: -36, az: -35.5, bx: -12, bz: -35.5, speed: 0.86, phase: 0.65 },
      { ax: 12, az: -35.6, bx: 36, bz: -35.6, speed: 0.92, phase: 0.25 },
      { ax: -29, az: -24, bx: -29, bz: 8, speed: 0.84, phase: 0.90 },
    ];
    walkRoutes.forEach((rt, idx) => {
      const rig = buildWalker(idx);
      const dist = Math.max(1, Math.hypot(rt.bx - rt.ax, rt.bz - rt.az));
      this.strollingVisitors.push({
        ...rig,
        ax: rt.ax,
        az: rt.az,
        bx: rt.bx,
        bz: rt.bz,
        dist,
        speed: rt.speed,
        t: rt.phase,
        dir: 1,
        stridePhase: Math.random() * Math.PI * 2,
      });
    });

    // 4 Standing Sightseers right on the Lakeside Wooden Viewing Deck looking out at Mt. Fuji & Lake Kawaguchiko!
    [
      [-3.8, -40.8],
      [-1.1, -40.6],
      [1.4, -40.9],
      [3.9, -40.7],
    ].forEach(([vx, vz], idx) => {
      const viewer = buildWalker(idx + 12);
      viewer.root.position.set(vx, 0.56, vz);
      viewer.root.rotation.y = Math.PI + (idx % 2 === 0 ? 0.14 : -0.14); // Facing -Z (Mt. Fuji!)
    });
  }

  /**
   * 100% Tree-Canopy Origin Spawn!
   * - ZERO petals ever spawn over the middle of the playable court!
   * - Calm weather: petals fall gently right beneath & around the 14 surrounding Sakura trees.
   * - Windy weather: upwind trees shed heavily so gusts naturally sweep petals from the trees into the court!
   */
  _pickTreeCanopySpawn(wx = 0, wz = 0, windMag = 0, initialSpreadY = false) {
    const trees = this.treeCanopies || [];
    if (trees.length === 0) return new THREE.Vector3(-15, 5.5, -14);

    let chosen = trees[Math.floor(Math.random() * trees.length)];
    if (windMag >= 1.2) {
      const wLen = Math.hypot(wx, wz) || 1;
      const wnx = wx / wLen;
      const wnz = wz / wLen;
      let totalW = 0;
      const weights = trees.map((t) => {
        const tLen = Math.hypot(t.x, t.z) || 1;
        const upwindDot = -(t.x / tLen) * wnx - (t.z / tLen) * wnz;
        const w = Math.max(0.12, 0.45 + upwindDot * (0.75 + windMag * 0.30));
        totalW += w;
        return w;
      });
      let pick = Math.random() * totalW;
      for (let i = 0; i < trees.length; i++) {
        pick -= weights[i];
        if (pick <= 0) {
          chosen = trees[i];
          break;
        }
      }
    }
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * chosen.radius;
    const y = initialSpreadY
      ? 0.4 + Math.random() * (chosen.maxY - 0.4)
      : chosen.minY + Math.random() * (chosen.maxY - chosen.minY);
    return new THREE.Vector3(chosen.x + Math.cos(ang) * rad, y, chosen.z + Math.sin(ang) * rad);
  }

  _buildInteractiveSakuraPetals() {
    const count = 280;
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.07);
    shape.bezierCurveTo(0.06, -0.04, 0.07, 0.05, 0.025, 0.08);
    shape.lineTo(0, 0.055);
    shape.lineTo(-0.025, 0.08);
    shape.bezierCurveTo(-0.07, 0.05, -0.06, -0.04, 0, -0.07);
    const petalGeo = new THREE.ShapeGeometry(shape, 4);

    const petalMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      alphaTest: 0.01,
      depthWrite: false,
    });
    this.petalsMesh = new THREE.InstancedMesh(petalGeo, petalMat, count);
    this.petalsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.petalsMesh.frustumCulled = false;

    const palette = [0xf9a8d4, 0xfbcfe8, 0xfff1f2, 0xf472b6];
    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      col.setHex(palette[i % palette.length]);
      this.petalsMesh.setColorAt(i, col);
      this.petalsData.push({
        pos: this._pickTreeCanopySpawn(0, 0, 0, true),
        vel: new THREE.Vector3(0, 0, 0),
        rot: new THREE.Euler(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28),
        rotSpd: new THREE.Vector3(
          (Math.random() - 0.5) * 2.2,
          (Math.random() - 0.5) * 2.6,
          (Math.random() - 0.5) * 1.8
        ),
        fallSpeed: 0.44 + Math.random() * 0.34,
        swayPhase: Math.random() * Math.PI * 2,
        scale: 0.85 + Math.random() * 0.65,
      });
    }
    if (this.petalsMesh.instanceColor) this.petalsMesh.instanceColor.needsUpdate = true;
    this.group.add(this.petalsMesh);

    // === Dedicated Ground Sakura Petal Accumulation Pool (1,800 flat ground petals!) ===
    // Dense romantic pink carpet directly under the Sakura trees, with only a light sparse touch inside the court!
    const maxGround = 1800;
    const gMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.90,
      alphaTest: 0.01,
      depthWrite: false,
    });
    this.groundPetalsMesh = new THREE.InstancedMesh(petalGeo, gMat, maxGround);
    this.groundPetalsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.groundPetalsMesh.frustumCulled = false;

    const dummy = this._dummy;
    for (let i = 0; i < maxGround; i++) {
      col.setHex(palette[i % palette.length]);
      this.groundPetalsMesh.setColorAt(i, col);
      // Seed 160 fallen petals concentrated beneath the sakura trees + just a few sparse petals near court edges
      const slot = { active: false, x: 0, z: 0, yaw: Math.random() * 6.28, scale: 0.95 + Math.random() * 0.65 };
      if (i < 160) {
        const seedPos = this._pickTreeCanopySpawn(0, 0, 0, false);
        const spot = this._pickNaturalPetalRestingSpot(seedPos.x, seedPos.z, 0);
        slot.active = true;
        slot.x = spot.x;
        slot.z = spot.z;
        dummy.position.set(slot.x, 0.005 + (i % 5) * 0.0007, slot.z);
        dummy.rotation.set(-Math.PI / 2, slot.yaw, 0);
        dummy.scale.setScalar(slot.scale);
      } else {
        dummy.position.set(0, -10, 0);
        dummy.scale.setScalar(0.0001);
      }
      dummy.updateMatrix();
      this.groundPetalsMesh.setMatrixAt(i, dummy.matrix);
      this.groundPetalsSlots.push(slot);
    }
    this.groundPetalCursor = 160;
    this.groundPetalActiveCount = 160;
    this.groundPetalsMesh.instanceMatrix.needsUpdate = true;
    if (this.groundPetalsMesh.instanceColor) this.groundPetalsMesh.instanceColor.needsUpdate = true;
    this.group.add(this.groundPetalsMesh);
  }

  /**
   * Keeps the playable court completely clean when there is no wind — petals settle ONLY under the trees!
   * When wind blows petals across from the trees (windMag >= 1.2), those wind-blown petals naturally settle where they land.
   */
  _pickNaturalPetalRestingSpot(rawX, rawZ, windMag = 0) {
    let x = THREE.MathUtils.clamp(rawX, -49.5, 49.5);
    let z = THREE.MathUtils.clamp(rawZ, -37.0, 29.0);
    const insideCourt = Math.abs(x) < COURT.HALF_WIDTH + 0.6 && Math.abs(z) < COURT.HALF_LENGTH + 0.6;
    if (insideCourt && windMag < 1.2) {
      const trees = this.treeCanopies || [];
      if (trees.length > 0) {
        const t = trees[Math.floor(Math.random() * trees.length)];
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random()) * (t.radius * 1.1);
        x = THREE.MathUtils.clamp(t.x + Math.cos(ang) * rad, -49.5, 49.5);
        z = THREE.MathUtils.clamp(t.z + Math.sin(ang) * rad, -37.0, 29.0);
      }
    }
    return { x, z };
  }

  _depositGroundPetal(rawX, rawZ, windMag = 0) {
    if (!this.groundPetalsMesh || !this.groundPetalsSlots.length) return;
    const idx = this.groundPetalCursor % this.groundPetalsSlots.length;
    this.groundPetalCursor = (this.groundPetalCursor + 1) % this.groundPetalsSlots.length;

    const spot = this._pickNaturalPetalRestingSpot(rawX, rawZ, windMag);
    const slot = this.groundPetalsSlots[idx];
    if (!slot.active) this.groundPetalActiveCount++;
    slot.active = true;
    slot.x = spot.x;
    slot.z = spot.z;
    slot.yaw = Math.random() * Math.PI * 2;

    const dummy = this._dummy;
    dummy.position.set(slot.x, 0.005 + (idx % 6) * 0.0006, slot.z);
    dummy.rotation.set(-Math.PI / 2, slot.yaw, 0);
    dummy.scale.setScalar(slot.scale);
    dummy.updateMatrix();
    this.groundPetalsMesh.setMatrixAt(idx, dummy.matrix);
    this.groundPetalsMesh.instanceMatrix.needsUpdate = true;
  }

  _buildScoreboard() {
    this.sb = createSharedScoreboardCanvas();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 1.6, 0.22),
      createCelMaterial({ color: 0x0f172a, bands: 2 })
    );
    frame.position.set(0, 3.4, -16.0);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.36), new THREE.MeshBasicMaterial({ map: this.sb.tex }));
    screen.position.set(0, 3.4, -15.86);
    this.group.add(frame, screen);
    this.updateScoreboard3D(0, 0, 'SPRING SAKURA 3v3', 0, 0);
  }

  _buildSpringStudents() {
    this.crowd = createCrowdController(this.group, [0xf97316, 0x0284c7, 0x1e293b, 0xf8fafc, 0xf472b6, 0x10b981], 0xfff1f2);
    // Left sideline: 3 organic rows (Row 1 dense seated on apron -> Row 2 standing -> Row 3 sparse standing!)
    this.crowd.spawnOrganicGallery({
      axis: 'z',
      range: [-10.2, 10.2],
      frontCoord: -7.8,
      outwardSign: -1,
      faceYaw: Math.PI / 2,
      baseY: 0,
      rows: 3,
      rowSpacing: 1.05,
      rowDensities: [0.84, 0.58, 0.32],
      rowBaseSteps: [0.95, 1.15, 1.48],
      stickProb: 0.28,
      rowPostures: ['seated', 'standing', 'standing'],
    });
    // Right sideline: benches at x=8.6 seated + 2 organic standing rows behind them (x=9.6..10.8)!
    [-5.6, -4.4, -3.4, 3.6, 4.8, 5.8].forEach((bz) => {
      if (Math.random() < 0.88) {
        this.crowd.spawn(8.55 + (Math.random() - 0.5) * 0.14, 0.46, bz + (Math.random() - 0.5) * 0.25, -Math.PI / 2, 0.22, 'seated');
      }
    });
    this.crowd.spawnOrganicGallery({
      axis: 'z',
      range: [-10.2, 10.2],
      frontCoord: 9.6,
      outwardSign: 1,
      faceYaw: -Math.PI / 2,
      baseY: 0,
      rows: 2,
      rowSpacing: 1.05,
      rowDensities: [0.68, 0.36],
      rowBaseSteps: [1.05, 1.42],
      stickProb: 0.25,
      rowPostures: ['standing', 'standing'],
    });
    // Far baseline behind court: 2 organic rows (Row 1 seated -> Row 2 standing)
    this.crowd.spawnOrganicGallery({
      axis: 'x',
      range: [-6.8, 6.8],
      frontCoord: -12.6,
      outwardSign: -1,
      faceYaw: 0,
      baseY: 0,
      rows: 2,
      rowSpacing: 1.05,
      rowDensities: [0.76, 0.44],
      rowBaseSteps: [1.0, 1.32],
      stickProb: 0.24,
      rowPostures: ['seated', 'standing'],
    });
  }

  updateScoreboard3D(pScore, oScore, label = 'SPRING SAKURA 3v3', pSets = 0, oSets = 0) {
    this.sb.draw(pScore, oScore, label, pSets, oSets, '#f472b6');
  }

  triggerNetWobble(impactPos = null) {
    this.net.trigger(impactPos);
  }

  triggerCrowdCheer(intensity = 1.0, triggerWave = false) {
    this.crowd.triggerCheer(intensity, triggerWave);
  }

  update(dt, env = null, ballInfo = null) {
    this.elapsed += dt;
    this.net.update(dt);
    this.crowd.update(dt, this.elapsed);
    this.windIndicator.update(this.elapsed, env?.windVec);

    // Update Mirror Lake Kawaguchiko shimmer & Day / Sunset / Night reflection palette!
    if (this.lakeUniforms) {
      this.lakeUniforms.uTime.value = this.elapsed;
      const windNorm = env ? THREE.MathUtils.clamp(env.windSpeed / 5.8, 0, 1) : 0;
      this.lakeUniforms.uWaveAmp.value = THREE.MathUtils.lerp(0.22, 1.15, windNorm);
      if (env?.isNight) {
        this.lakeUniforms.uSkyTop.value.setHex(0x0b1736);
        this.lakeUniforms.uSkyHorizon.value.setHex(0x1e3a5f);
        this.lakeUniforms.uDeepWater.value.setHex(0x061024);
        this.lakeUniforms.uFujiBlue.value.setHex(0x1f355c);
        this.lakeUniforms.uFujiSnow.value.setHex(0xcbd5e1);
      } else if (env?.timeOfDay === 'sunset') {
        this.lakeUniforms.uSkyTop.value.setHex(0x4b5c94);
        this.lakeUniforms.uSkyHorizon.value.setHex(0xfdba74);
        this.lakeUniforms.uDeepWater.value.setHex(0x1f365c);
        this.lakeUniforms.uFujiBlue.value.setHex(0x525d8a);
        this.lakeUniforms.uFujiSnow.value.setHex(0xffedd5);
      } else {
        this.lakeUniforms.uSkyTop.value.setHex(0x3b82f6);
        this.lakeUniforms.uSkyHorizon.value.setHex(0xc7e2ff);
        this.lakeUniforms.uDeepWater.value.setHex(0x1d4e89);
        this.lakeUniforms.uFujiBlue.value.setHex(0x5273a1);
        this.lakeUniforms.uFujiSnow.value.setHex(0xf8fbff);
      }
    }

    // Glow vending machine drink displays warmly in Sunset / Night (🌙 月亮) modes!
    if (this.vendingGlowMats && this.vendingGlowMats.length > 0) {
      const glowTarget = env?.isNight ? 1.35 : env?.timeOfDay === 'sunset' ? 0.78 : 0.25;
      for (const m of this.vendingGlowMats) {
        m.emissiveIntensity = glowTarget;
      }
    }

    // Subtle swaying of seated picnickers & smooth leisurely walking of park visitors!
    for (const s of this.picnicSitters) {
      s.upper.rotation.z = Math.sin(this.elapsed * 1.5 + s.phase) * 0.05;
      s.upper.rotation.x = Math.sin(this.elapsed * 0.9 + s.phase) * 0.03;
    }
    for (const w of this.strollingVisitors) {
      w.t += (w.speed / w.dist) * dt * w.dir;
      if (w.t >= 1) {
        w.t = 1;
        w.dir = -1;
      } else if (w.t <= 0) {
        w.t = 0;
        w.dir = 1;
      }
      const x = THREE.MathUtils.lerp(w.ax, w.bx, w.t);
      const z = THREE.MathUtils.lerp(w.az, w.bz, w.t);
      const dx = (w.bx - w.ax) * w.dir;
      const dz = (w.bz - w.az) * w.dir;
      w.stridePhase += dt * w.speed * 5.6;
      const swing = Math.sin(w.stridePhase) * 0.48;
      w.root.position.set(x, Math.abs(Math.cos(w.stridePhase)) * 0.04, z);
      w.root.rotation.y = Math.atan2(dx, dz);
      w.leftLeg.rotation.x = swing;
      w.rightLeg.rotation.x = -swing;
      w.leftArm.rotation.x = -swing * 0.72;
      w.rightArm.rotation.x = swing * 0.72;
    }

    const wx = env?.windVec ? env.windVec.x : 0.0;
    const wz = env?.windVec ? env.windVec.z : 0.0;
    const windMag = env ? env.windSpeed : 0.0;
    const dummy = this._dummy;

    // Gentle breeze flutter across all lacy blossom sprays!
    const swayAmp = 0.03 + windMag * 0.015;
    for (const layer of this.blossomLayers) {
      const items = layer.items;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const w = Math.sin(this.elapsed * (1.7 + windMag * 0.25) + it.phase) * swayAmp;
        dummy.position.set(it.pos.x + w * 1.4, it.pos.y, it.pos.z + w * 0.8);
        dummy.rotation.set(it.tilt + w, it.rotY, it.tilt * 0.6 - w);
        dummy.scale.setScalar(it.size);
        dummy.updateMatrix();
        layer.mesh.setMatrixAt(i, dummy.matrix);
      }
      layer.mesh.instanceMatrix.needsUpdate = true;
    }

    // Update 340 tumbling 3D Sakura Petals (wind deflection + volleyball slipstream wake!)
    if (this.petalsMesh) {
      const hasBall = Boolean(ballInfo && ballInfo.active && ballInfo.pos && ballInfo.vel);
      const ballSpd = hasBall ? ballInfo.vel.length() : 0;

      for (let i = 0; i < this.petalsData.length; i++) {
        const p = this.petalsData[i];

        if (hasBall && ballSpd > 3.5) {
          const dx = p.pos.x - ballInfo.pos.x;
          const dy = p.pos.y - ballInfo.pos.y;
          const dz = p.pos.z - ballInfo.pos.z;
          const distSq = dx * dx + dy * dy + dz * dz;
          if (distSq < 8.5) {
            const dist = Math.max(0.25, Math.sqrt(distSq));
            const falloff = (1 - dist / 2.92) * THREE.MathUtils.clamp(ballSpd / 14, 0.35, 1.6);
            p.vel.x += (ballInfo.vel.x * 0.38 + (dx / dist) * 3.8) * falloff * dt * 10;
            p.vel.y += (ballInfo.vel.y * 0.25 + 2.2) * falloff * dt * 10;
            p.vel.z += (ballInfo.vel.z * 0.38 + (dz / dist) * 3.8) * falloff * dt * 10;
          }
        }

        p.vel.multiplyScalar(Math.max(0, 1 - dt * 2.6));

        const swayX = Math.sin(this.elapsed * 1.4 + p.swayPhase) * (0.28 + windMag * 0.08);
        const swayZ = Math.cos(this.elapsed * 1.2 + p.swayPhase) * (0.24 + windMag * 0.06);
        // Stronger wind carries petals further horizontally from the surrounding trees across the court!
        const windCarry = windMag >= 1.8 ? 1.55 : 0.95;
        const fallScale = Math.max(0.55, 1.0 - windMag * 0.075);

        p.pos.x += (wx * windCarry + swayX + p.vel.x) * dt;
        p.pos.y += (-p.fallSpeed * fallScale + p.vel.y) * dt;
        p.pos.z += (wz * windCarry + swayZ + p.vel.z) * dt;

        p.rot.x += p.rotSpd.x * dt * (1 + windMag * 0.22);
        p.rot.y += p.rotSpd.y * dt * (1 + windMag * 0.22);
        p.rot.z += p.rotSpd.z * dt;

        // Strict ground contact (y <= 0.02): deposit fallen petal onto Ground Petal Pool before respawning in a tree!
        if (p.pos.y <= 0.02) {
          if (p.pos.z >= -37.4) {
            this._depositGroundPetal(p.pos.x, p.pos.z, windMag);
          }
          p.pos.copy(this._pickTreeCanopySpawn(wx, wz, windMag, false));
          p.vel.set(wx * (windMag >= 1.8 ? 0.55 : 0.1), 0, wz * (windMag >= 1.8 ? 0.55 : 0.1));
        } else if (Math.abs(p.pos.x) > 54.0 || p.pos.z < -39.0 || p.pos.z > 32.0) {
          // Out of grove bounds -> respawn cleanly back inside an upwind tree canopy (no court-center teleport!)
          p.pos.copy(this._pickTreeCanopySpawn(wx, wz, windMag, false));
          p.vel.set(wx * 0.45, 0, wz * 0.45);
        }

        dummy.position.copy(p.pos);
        dummy.rotation.copy(p.rot);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        this.petalsMesh.setMatrixAt(i, dummy.matrix);
      }

      // Strong Wind Gust Lift-Off: when wind is Medium/Strong, blow settled ground petals back up into swirling air!
      if (windMag >= 2.8 && this.groundPetalsMesh && this.groundPetalActiveCount > 40) {
        const liftChance = THREE.MathUtils.clamp((windMag - 2.4) * 0.16, 0.04, 0.65);
        if (Math.random() < liftChance) {
          const gIdx = Math.floor(Math.random() * this.groundPetalsSlots.length);
          const slot = this.groundPetalsSlots[gIdx];
          if (slot.active) {
            slot.active = false;
            this.groundPetalActiveCount = Math.max(0, this.groundPetalActiveCount - 1);
            dummy.position.set(0, -10, 0);
            dummy.scale.setScalar(0.0001);
            dummy.updateMatrix();
            this.groundPetalsMesh.setMatrixAt(gIdx, dummy.matrix);
            this.groundPetalsMesh.instanceMatrix.needsUpdate = true;

            // Launch an airborne petal right from that ground spot with upward + downwind gust velocity!
            const airP = this.petalsData[Math.floor(Math.random() * this.petalsData.length)];
            airP.pos.set(slot.x, 0.08, slot.z);
            airP.vel.set(wx * 0.95 + (Math.random() - 0.5) * 1.2, 2.2 + windMag * 0.35, wz * 0.95 + (Math.random() - 0.5) * 1.2);
          }
        }
      }

      this.petalsMesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
