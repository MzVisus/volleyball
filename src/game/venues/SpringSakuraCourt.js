import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createCrowdController,
  createSculptedSnowMountainRange,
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
    this._dummy = new THREE.Object3D();

    this._buildSpringSkyAndLighting();
    this._buildMintBlueCourt();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0xf8fafc, padColor: 0xf472b6, tapeColor: 0xffffff });
    this.windIndicator = createWindIndicator(this.group, 6.2, -3.5);
    this._buildSakuraGroveAndScenicBackdrop();
    this._buildInteractiveSakuraPetals();
    this._buildScoreboard();
    this._buildSpringStudents();
  }

  _buildSpringSkyAndLighting() {
    this.scene.background = new THREE.Color(0x60a5fa);
    this.scene.fog = new THREE.Fog(0xdbeafe, 46, 142);

    const skyDome = createSkyShaderDome({
      radius: 136,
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
    const parkGrass = new THREE.Mesh(
      new THREE.PlaneGeometry(165, 165),
      new THREE.MeshLambertMaterial({ map: getLushLawnTexture(24, 24) })
    );
    parkGrass.rotation.x = -Math.PI / 2;
    parkGrass.position.y = -0.04;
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

    const treeSpecs = [
      [-15.8, -14.2, 1.25, 'rosy_pink'],
      [-16.2, -5.8, 1.18, 'blush_white'],
      [-16.0, 2.8, 1.22, 'rosy_pink'],
      [-15.5, 11.8, 1.15, 'blush_white'],
      [15.6, -13.5, 1.22, 'blush_white'],
      [16.2, -4.5, 1.28, 'rosy_pink'],
      [15.8, 5.2, 1.18, 'blush_white'],
      [15.4, 13.0, 1.15, 'rosy_pink'],
      [-10.2, -21.2, 1.32, 'rosy_pink'],
      [-2.2, -21.8, 1.36, 'rosy_pink'],
      [6.4, -21.2, 1.34, 'blush_white'],
      [13.5, -20.5, 1.26, 'blush_white'],
      [-7.2, 20.5, 1.15, 'blush_white'],
      [7.2, 20.2, 1.18, 'rosy_pink'],
    ];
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

    // === Distant Snow-Capped Spring Mountain Peak + Classic Japanese Tiled Roof Pavilion (echoing reference photo!) ===
    this._buildDistantSnowPeakBackdrop();
  }

  _buildDistantSnowPeakBackdrop() {
    // High-resolution photo-accurate jagged glacial snow massif on the far northern horizon (-Z = -98)
    // featuring razor-sharp spires, fluted ice ribs, sunlit snow-white faces & crisp cobalt shadows!
    const mtn = createSculptedSnowMountainRange({
      width: 142,
      depth: 42,
      heightScale: 42,
      segX: 120,
      segZ: 36,
      heroOffsetX: -0.18, // Hero snow peak slightly left-of-center framing the sakura grove!
      baseY: -3.5,
      fogAffected: true,
      sunDir: new THREE.Vector3(-0.62, 0.56, 0.55),
    });
    mtn.position.set(0, 0, -96);
    this.group.add(mtn);

    // Traditional Japanese tiled-roof school/temple pavilion roof peeking gently behind the left sakura grove
    const roofMat = createCelMaterial({ color: 0x334155, bands: 2, shadowTint: 0x0f172a });
    const wallMat = createCelMaterial({ color: 0xf1ece1, bands: 2, shadowTint: 0x94a3b8 });
    const pav = new THREE.Group();
    pav.position.set(-14, 0, -34);
    const body = new THREE.Mesh(new THREE.BoxGeometry(11, 5.2, 7), wallMat);
    body.position.y = 2.6;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(8.5, 3.6, 4), roofMat);
    roof.position.y = 6.9;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.25, 1.0, 0.85);
    pav.add(body, roof);
    this.group.add(pav);
  }

  _buildInteractiveSakuraPetals() {
    const count = 340;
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
        pos: new THREE.Vector3((Math.random() - 0.5) * 28, 0.2 + Math.random() * 11.5, (Math.random() - 0.5) * 34),
        vel: new THREE.Vector3(0, 0, 0),
        rot: new THREE.Euler(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28),
        rotSpd: new THREE.Vector3(
          (Math.random() - 0.5) * 2.2,
          (Math.random() - 0.5) * 2.6,
          (Math.random() - 0.5) * 1.8
        ),
        fallSpeed: 0.42 + Math.random() * 0.36,
        swayPhase: Math.random() * Math.PI * 2,
        scale: 0.85 + Math.random() * 0.65,
      });
    }
    if (this.petalsMesh.instanceColor) this.petalsMesh.instanceColor.needsUpdate = true;
    this.group.add(this.petalsMesh);

    // === Dedicated Ground Sakura Petal Accumulation Pool (1,800 flat ground petals!) ===
    // Starts with light scattered petals near trees & net poles, progressively thickens as airborne petals land (y <= 0.02),
    // and strong wind gusts lift grounded petals back up into swirling flight!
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
      // Initialize hidden below ground; seed first 110 lightly around tree grass & net poles!
      const slot = { active: false, x: 0, z: 0, yaw: Math.random() * 6.28, scale: 0.95 + Math.random() * 0.65 };
      if (i < 110) {
        const spot = this._pickNaturalPetalRestingSpot((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 32);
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
    this.groundPetalCursor = 110;
    this.groundPetalActiveCount = 110;
    this.groundPetalsMesh.instanceMatrix.needsUpdate = true;
    if (this.groundPetalsMesh.instanceColor) this.groundPetalsMesh.instanceColor.needsUpdate = true;
    this.group.add(this.groundPetalsMesh);
  }

  /**
   * Naturally biases settled ground sakura petals toward sidelines, under net poles & sakura tree grass,
   * while still allowing gentle sparse petals across the playable mint-green court!
   */
  _pickNaturalPetalRestingSpot(rawX, rawZ) {
    let x = THREE.MathUtils.clamp(rawX, -15.2, 15.2);
    let z = THREE.MathUtils.clamp(rawZ, -17.5, 17.5);
    const insideCourt = Math.abs(x) < COURT.HALF_WIDTH - 0.15 && Math.abs(z) < COURT.HALF_LENGTH - 0.15;
    if (insideCourt && Math.random() < 0.72) {
      const r = Math.random();
      if (r < 0.22) {
        // Cluster softly around left/right net poles!
        const side = x < 0 ? -1 : 1;
        x = side * (COURT.HALF_WIDTH + 0.55) + (Math.random() - 0.5) * 1.9;
        z = (Math.random() - 0.5) * 2.4;
      } else if (r < 0.75) {
        // Drift to outer sidelines & bench borders
        const side = x < 0 ? -1 : 1;
        x = side * (COURT.HALF_WIDTH + 0.35 + Math.random() * 6.8);
      } else {
        // Drift to far/near baseline apron & tree edges
        const end = z < 0 ? -1 : 1;
        z = end * (COURT.HALF_LENGTH + 0.35 + Math.random() * 6.5);
      }
    }
    return { x, z };
  }

  _depositGroundPetal(rawX, rawZ) {
    if (!this.groundPetalsMesh || !this.groundPetalsSlots.length) return;
    const idx = this.groundPetalCursor % this.groundPetalsSlots.length;
    this.groundPetalCursor = (this.groundPetalCursor + 1) % this.groundPetalsSlots.length;

    const spot = this._pickNaturalPetalRestingSpot(rawX, rawZ);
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

    const wx = env?.windVec ? env.windVec.x : 0.35;
    const wz = env?.windVec ? env.windVec.z : 0.08;
    const windMag = env ? env.windSpeed : 0.4;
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

        const swayX = Math.sin(this.elapsed * 1.4 + p.swayPhase) * 0.45;
        const swayZ = Math.cos(this.elapsed * 1.2 + p.swayPhase) * 0.38;

        p.pos.x += (wx * 0.78 + swayX + p.vel.x) * dt;
        p.pos.y += (-p.fallSpeed + p.vel.y) * dt;
        p.pos.z += (wz * 0.78 + swayZ + p.vel.z) * dt;

        p.rot.x += p.rotSpd.x * dt * (1 + windMag * 0.22);
        p.rot.y += p.rotSpd.y * dt * (1 + windMag * 0.22);
        p.rot.z += p.rotSpd.z * dt;

        // Strict ground contact (y <= 0.02): deposit fallen petal onto Ground Petal Pool before respawning!
        if (p.pos.y <= 0.02) {
          this._depositGroundPetal(p.pos.x, p.pos.z);
          p.pos.set((Math.random() - 0.5) * 28, 9.5 + Math.random() * 3.2, (Math.random() - 0.5) * 34);
          p.vel.set(0, 0, 0);
        }
        if (p.pos.x > 15) p.pos.x = -15;
        if (p.pos.x < -15) p.pos.x = 15;
        if (p.pos.z > 18) p.pos.z = -18;
        if (p.pos.z < -18) p.pos.z = 18;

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
