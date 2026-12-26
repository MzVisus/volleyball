import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createAmbientBirds,
  createBroadleafTree,
  createPineTree,
  createSculptedSnowMountainRange,
  createSharedScoreboardCanvas,
  createSkyShaderDome,
  createWindIndicator,
  fbm2D,
  getLushLawnBumpTexture,
  getLushLawnTexture,
  ridgedFbm2D,
} from './VenueCommon.js';

/**
 * Venue #9: WildMeadowCourt (⑨ 荒郊野外草坪球場 — 室外場・實景濃密草坪升級)
 * - Photo-accurate vibrant sunlit emerald-to-lime grass lawn:
 *   * High-detail fine-blade turf ground texture + crisp white chalk court lines
 *   * 3,600 real 3D multi-blade grass tufts (single InstancedMesh draw call!) carpeting the field & outer meadow
 *     with GPU-animated wind ripple waves & root-to-tip sunlit gradient shading!
 * - Rustic wooden ranch fences, photo-accurate broadleaf trees & pine woodland, soft turf bounce (-15%), gliding birds!
 */

function createMeadowMountainSlopeTextures() {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 512;
  colorCanvas.height = 512;
  const cCtx = colorCanvas.getContext('2d');
  cCtx.fillStyle = '#dcdcdc';
  cCtx.fillRect(0, 0, 512, 512);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d');
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 140; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 18 + Math.random() * 44;
    const bright = i % 2 === 0;
    const g = cCtx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, bright ? 'rgba(255,255,255,0.16)' : 'rgba(65,72,58,0.18)');
    g.addColorStop(1, 'rgba(220,220,220,0)');
    cCtx.fillStyle = g;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    const bg = bCtx.createRadialGradient(x, y, 2, x, y, r);
    bg.addColorStop(0, bright ? 'rgba(222,222,222,0.28)' : 'rgba(30,30,30,0.32)');
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    bCtx.fillStyle = bg;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  for (let i = 0; i < 360; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const len = 24 + Math.random() * 78;
    const sway = (Math.random() - 0.5) * 18;
    const dark = i % 2 === 0;
    cCtx.strokeStyle = dark ? 'rgba(70,76,68,0.20)' : 'rgba(252,250,242,0.18)';
    cCtx.lineWidth = 1.2 + Math.random() * 2.6;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.quadraticCurveTo(x + sway * 0.5, y + len * 0.5, x + sway, y + len);
    cCtx.stroke();

    bCtx.strokeStyle = dark ? 'rgba(24,24,24,0.40)' : 'rgba(232,232,232,0.36)';
    bCtx.lineWidth = 1.4 + Math.random() * 2.8;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.quadraticCurveTo(x + sway * 0.5, y + len * 0.5, x + sway, y + len);
    bCtx.stroke();
  }

  for (let i = 0; i < 5200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = 156 + Math.floor(Math.random() * 98);
    cCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    cCtx.fillRect(x, y, 2 + Math.random() * 2.5, 2 + Math.random() * 4);
    const bShade = 60 + Math.floor(Math.random() * 145);
    bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    bCtx.fillRect(x, y, 2 + Math.random() * 2.5, 2 + Math.random() * 4);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(24, 10);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(24, 10);

  return { map, bumpMap };
}

/**
 * Generates 7 Stacked Micro-Turf Shell Textures (512x512 transparent CanvasTextures):
 * - Deterministic per-blade seed array of 22,000 sub-centimeter fine grass strands!
 * - Each vertical shell layer slices those EXACT same 22,000 tiny grass strands slightly higher
 *   and slightly thinner (root -> mid -> velvety sunlit tip), creating 100% seamless, wall-to-wall
 *   plush fine-pile grass carpet across the entire floor with ZERO gaps and ZERO chunky spikes!
 */
function createPlushTurfShellTextures(layerCount = 7) {
  const strandCount = 22000;
  const xs = new Float32Array(strandCount);
  const ys = new Float32Array(strandCount);
  const heights = new Float32Array(strandCount);
  const leanX = new Float32Array(strandCount);
  const leanY = new Float32Array(strandCount);
  const hueVar = new Float32Array(strandCount);

  for (let i = 0; i < strandCount; i++) {
    xs[i] = Math.random() * 512;
    ys[i] = Math.random() * 512;
    heights[i] = 0.42 + Math.random() * 0.58; // Natural tiny height variation (0.42 .. 1.0)
    const ang = Math.random() * Math.PI * 2;
    const lean = 1.2 + Math.random() * 2.4;
    leanX[i] = Math.cos(ang) * lean;
    leanY[i] = Math.sin(ang) * lean;
    hueVar[i] = Math.random();
  }

  const textures = [];
  const cRoot = new THREE.Color(0x28560d);
  const cMid = new THREE.Color(0x529b1e);
  const cTip = new THREE.Color(0x9be048);
  const cWarm = new THREE.Color(0xb2e85c);
  const tmp = new THREE.Color();

  for (let layer = 0; layer < layerCount; layer++) {
    const hFrac = (layer + 1) / layerCount; // 0.14 .. 1.0
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    // Subtle color brightening from shadowed root layer up to sunlit velvety top tips!
    const radius = THREE.MathUtils.lerp(1.55, 0.72, hFrac);

    for (let i = 0; i < strandCount; i++) {
      if (heights[i] < hFrac * 0.94) continue;
      // Each grass fiber curves delicately outward as it rises through the shell slices
      const px = (xs[i] + leanX[i] * hFrac + 512) % 512;
      const py = (ys[i] + leanY[i] * hFrac + 512) % 512;

      if (hFrac < 0.52) {
        tmp.copy(cRoot).lerp(cMid, hFrac / 0.52);
      } else {
        tmp.copy(cMid).lerp(cTip, (hFrac - 0.52) / 0.48);
      }
      if (hueVar[i] > 0.76) {
        tmp.lerp(cWarm, 0.25);
      } else if (hueVar[i] < 0.22) {
        tmp.multiplyScalar(0.84);
      }

      ctx.fillStyle = `rgb(${Math.round(tmp.r * 255)},${Math.round(tmp.g * 255)},${Math.round(tmp.b * 255)})`;
      ctx.fillRect(px - radius * 0.5, py - radius * 0.5, radius * 1.25, radius * 1.25);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(36, 42);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    textures.push(tex);
  }
  return textures;
}

function createMultiBladeGrassTuftGeometry(isWhitePainted = false) {
  // 7 ultra-slender, tiny hair-fine grass fibers (only 6mm wide!) for seamless close-up 3D grazing parallax!
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];

  const rootCol = new THREE.Color(isWhitePainted ? 0xdbe4ea : 0x26540d);
  const midCol = new THREE.Color(isWhitePainted ? 0xf4f7fa : 0x529b1e);
  const tipCol = new THREE.Color(isWhitePainted ? 0xffffff : 0x9ce04a);

  const bladeCount = 7;
  let vOff = 0;

  for (let b = 0; b < bladeCount; b++) {
    const ang = (b / bladeCount) * Math.PI * 2 + (b % 2) * 0.24;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const px = -sa;
    const pz = ca;
    const h = 0.80 + (b % 3) * 0.10;
    const lean = 0.18 + (b % 2) * 0.10;
    // Ultra-thin fine grass fibers (never chunky triangles!)
    const baseW = 0.0065;
    const midW = 0.0040;
    const ox = ca * 0.016;
    const oz = sa * 0.016;

    const verts = [
      [ox - px * baseW, 0, oz - pz * baseW, rootCol],
      [ox + px * baseW, 0, oz + pz * baseW, rootCol],
      [ox + ca * lean * 0.48 - px * midW, h * 0.56, oz + sa * lean * 0.48 - pz * midW, midCol],
      [ox + ca * lean * 0.48 + px * midW, h * 0.56, oz + sa * lean * 0.48 + pz * midW, midCol],
      [ox + ca * lean, h, oz + sa * lean, tipCol],
    ];
    verts.forEach(([x, y, z, col]) => {
      positions.push(x, y, z);
      normals.push(ca * 0.18, 0.98, sa * 0.18);
      colors.push(col.r, col.g, col.b);
    });
    indices.push(vOff + 0, vOff + 1, vOff + 2);
    indices.push(vOff + 1, vOff + 3, vOff + 2);
    indices.push(vOff + 2, vOff + 3, vOff + 4);
    vOff += 5;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

export class WildMeadowCourt {
  constructor(scene) {
    this.id = 'wild_meadow';
    this.displayName = '荒郊野外草坪球場';
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.elapsed = 0;
    this.turfShellLayers = [];
    this.grassUniforms = {
      uTime: { value: 0 },
      uWindX: { value: 0.35 },
      uWindZ: { value: 0.12 },
      uWindAmp: { value: 0.04 },
    };

    this._buildCountrySky();
    this._buildMeadowField();
    this._build3DGrassCarpet();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0x78350f, padColor: null, tapeColor: 0xfef9c3 });
    this.windIndicator = createWindIndicator(this.group, 6.2, -3.5);
    this._buildWoodFenceAndForest();
    this._buildScoreboard();
    this.birds = createAmbientBirds(this.group, 10, 12.5, 24);
  }

  _buildCountrySky() {
    this.scene.background = new THREE.Color(0x4b93f2);
    this.scene.fog = new THREE.Fog(0xcfe8ff, 56, 178);

    const skyDome = createSkyShaderDome({
      radius: 185,
      zenithColor: 0x1652b8,
      midColor: 0x5aaef8,
      horizonColor: 0xf0f7ff,
      sunColor: 0xfffbeb,
      sunGlowColor: 0xfde047,
      sunDirection: new THREE.Vector3(-0.52, 0.48, -0.7),
      sunSize: 0.03,
      sunGlowPower: 8.0,
      sunIntensity: 0.95,
      showSun: true,
    });
    this.skyDomeMesh = skyDome.mesh;
    this.skyUniforms = skyDome.uniforms;
    this.skyFlareSprite = skyDome.flareSprite;
    this.group.add(skyDome.mesh);

    const hemi = new THREE.HemisphereLight(0xf4fde8, 0x365314, 1.08);
    this.group.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4cc, 2.15);
    sun.position.set(-16, 17, -14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 54;
    sun.shadow.camera.left = -15;
    sun.shadow.camera.right = 15;
    sun.shadow.camera.top = 16;
    sun.shadow.camera.bottom = -16;
    sun.shadow.bias = -0.0005;
    this.group.add(sun);
  }

  _buildMeadowField() {
    // Ultra-fine plush wall-to-wall short turf backing (zero bald gaps anywhere on the ground!)
    const outerGrassMat = new THREE.MeshStandardMaterial({
      map: getLushLawnTexture(48, 48),
      bumpMap: getLushLawnBumpTexture(48, 48),
      bumpScale: 0.04,
      roughness: 0.90,
      metalness: 0.0,
    });
    const meadow = new THREE.Mesh(new THREE.PlaneGeometry(165, 165), outerGrassMat);
    meadow.rotation.x = -Math.PI / 2;
    meadow.position.y = -0.012;
    meadow.receiveShadow = true;
    this.group.add(meadow);

    // Clean, ultra-fine velvety short-pile turf base inside court lines
    const pitchMat = new THREE.MeshStandardMaterial({
      map: getLushLawnTexture(10, 18),
      bumpMap: getLushLawnBumpTexture(10, 18),
      bumpScale: 0.035,
      color: 0xf4ffe8,
      roughness: 0.88,
      metalness: 0.0,
    });
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(COURT.WIDTH + 0.5, COURT.LENGTH + 0.5), pitchMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = -0.002;
    pitch.receiveShadow = true;
    this.group.add(pitch);

    // 7-Layer Stacked Plush Micro-Turf Shell Carpet (壁到壁 100% 滿鋪極細短毛草皮！):
    // Covers the entire 52m x 60m court & meadow floor with millions of sub-centimeter plush velvet grass fibers
    // that catch real sunlight & crisp shadows just like the reference carpet turf photo!
    const shellTextures = createPlushTurfShellTextures(7);
    const shellGeo = new THREE.PlaneGeometry(52, 60);
    shellGeo.rotateX(-Math.PI / 2);
    shellTextures.forEach((tex, idx) => {
      const hFrac = (idx + 1) / shellTextures.length;
      const shellMat = new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.34,
        roughness: 0.90,
        metalness: 0.0,
        side: THREE.FrontSide,
      });
      const shellMesh = new THREE.Mesh(shellGeo, shellMat);
      shellMesh.position.y = 0.003 + hFrac * 0.026; // Total plush pile height: ~2.9cm!
      shellMesh.receiveShadow = true;
      this.group.add(shellMesh);
      this.turfShellLayers.push({ tex, hFrac });
    });

    // Crisp white court lines resting cleanly on top of the 2.9cm plush turf carpet
    addStandardCourtLines(this.group, 0xfefce8, 0.088, 0.031);

    // Replace old squashed sphere hills with intricately sculpted 360° green mountain ridges & distant snow peak!
    this._buildMeadowMountainRange();
  }

  /**
   * SINGLE CONTINUOUS 360° Sculpted Countryside & Alpine Ridge Range surrounding the Wild Meadow (ZERO Z-fighting!):
   * - Ridged Multifractal FBM knife-edge grassy ridges, branching buttress spurs, dark conifer foothills,
   *   exposed steep slate crags, pale scree chutes & a distant glacial snow massif peeking over the northern pass!
   */
  _buildMeadowMountainRange() {
    const radialSegs = 76;
    const angularSegs = 220;
    const rMin = 42;
    const rMax = 128;

    const vertCount = (radialSegs + 1) * (angularSegs + 1);
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const uCoords = new Float32Array(vertCount);
    const ridgeMeta = new Float32Array(vertCount);
    const gullyMeta = new Float32Array(vertCount);
    const indices = [];

    let ptr = 0;
    for (let ir = 0; ir <= radialSegs; ir++) {
      const u = ir / radialSegs; // 0 (meadow edge) -> 1 (far rear mountain skyline)
      const r = THREE.MathUtils.lerp(rMin, rMax, u);

      const frontRidgeEnv = Math.exp(-Math.pow((u - 0.38) / 0.22, 2));
      const midCliffEnv = Math.exp(-Math.pow((u - 0.66) / 0.16, 2));
      const farCragEnv = Math.exp(-Math.pow((u - 0.88) / 0.14, 2));
      // Smoothly emerge from flat meadow ground (y = -0.35) right outside the woodland belt!
      const meadowBlend = THREE.MathUtils.smoothstep(u, 0.02, 0.18);

      for (let ia = 0; ia <= angularSegs; ia++) {
        const v = ia / angularSegs;
        const ang = v * Math.PI * 2;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const x = cosA * r;
        const z = sinA * r;

        const wx = x * 0.024;
        const wz = z * 0.024;

        const macroRidge = ridgedFbm2D(wx * 1.1 + 2.6, wz * 1.1 - 3.9, 5);
        const spurRibs = ridgedFbm2D(wx * 2.5 - 6.2, wz * 2.5 + 4.1, 4);
        const fineCrags = ridgedFbm2D(wx * 5.4 + 1.1, wz * 5.4 - 2.3, 3);

        const angDiff = (target) => {
          let d = ang - target;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          return d;
        };

        // Iconic twin sunlit green peaks framing a scenic northern pass (-Z) revealing the distant snow peak!
        const northLeftPeak = Math.exp(-Math.pow(angDiff(-Math.PI * 0.67) / 0.34, 2)) * 16.0;
        const northRightPeak = Math.exp(-Math.pow(angDiff(-Math.PI * 0.30) / 0.32, 2)) * 14.5;
        const eastPeak = Math.exp(-Math.pow(angDiff(0.32) / 0.46, 2)) * 14.0;
        const southPeak = Math.exp(-Math.pow(angDiff(Math.PI * 0.55) / 0.50, 2)) * 13.5;
        const westPeak = Math.exp(-Math.pow(angDiff(Math.PI * 0.92) / 0.42, 2)) * 14.5;
        const northPassDip = 1.0 - Math.exp(-Math.pow(angDiff(-Math.PI * 0.49) / 0.18, 2)) * 0.50;

        const gullyNoise = ridgedFbm2D(cosA * 6.0 + u * 2.6, sinA * 6.0 + u * 2.6, 3);
        const gullyCarve = Math.pow(Math.max(0, 0.52 - gullyNoise), 1.6) * 9.5;

        const frontGrassPeaks =
          frontRidgeEnv *
          ((northLeftPeak + northRightPeak + eastPeak + southPeak + westPeak) * northPassDip +
            5.5 +
            macroRidge * 12.5 +
            spurRibs * 4.5 +
            fineCrags * 1.4 -
            gullyCarve * 0.55);

        const wallFlutes = ridgedFbm2D(cosA * 9.5 + 2.4, sinA * 9.5 - 1.5, 4);
        const midSlateWall =
          midCliffEnv * (10.0 + macroRidge * 14.0 + wallFlutes * 5.2 - gullyCarve * 0.4) * (0.72 + 0.32 * Math.sin(ang * 2 + 1.8));

        const snowWindowDip = 1.0 - Math.exp(-Math.pow(angDiff(-Math.PI * 0.48) / 0.22, 2)) * 0.46;
        const farCrags =
          farCragEnv * snowWindowDip * (13.5 + macroRidge * 18.0 + spurRibs * 8.0 + fineCrags * 3.0);

        const y = -0.5 + Math.max(0, frontGrassPeaks + midSlateWall + farCrags) * meadowBlend;

        positions[ptr * 3] = x;
        positions[ptr * 3 + 1] = y;
        positions[ptr * 3 + 2] = z;
        uvs[ptr * 2] = v * 3.0;
        uvs[ptr * 2 + 1] = u * 1.4;
        uCoords[ptr] = u;
        ridgeMeta[ptr] = macroRidge * 0.65 + spurRibs * 0.35;
        gullyMeta[ptr] = gullyCarve;
        ptr++;
      }
    }

    const rowStride = angularSegs + 1;
    for (let ir = 0; ir < radialSegs; ir++) {
      for (let ia = 0; ia < angularSegs; ia++) {
        const a = ir * rowStride + ia;
        const b = a + 1;
        const c = (ir + 1) * rowStride + ia;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const normAttr = geo.attributes.normal;
    const colors = new Float32Array(vertCount * 3);

    const colFoothillFir = new THREE.Color(0x1b361a);  // Dark conifer woodland foothills & saddles
    const colGrassShade = new THREE.Color(0x3e6121);   // Shaded mossy/bamboo grass slopes
    const colGrassSun = new THREE.Color(0x6d9032);     // Sunlit velvety olive-green mountain slopes
    const colGrassGold = new THREE.Color(0xa2a445);    // Warm sunlit golden ridge crests
    const colDarkSlate = new THREE.Color(0x36414a);    // Exposed sheer dark alpine slate cliffs
    const colMidRock = new THREE.Color(0x5d6870);      // Protruding rocky crag outcrops
    const colPaleScree = new THREE.Color(0x8d9599);    // Pale gray scree chutes & gravel slides
    const colFarCrag = new THREE.Color(0x4d637d);      // Hazy blue-gray outer mountain range
    const sunDir = new THREE.Vector3(-0.56, 0.56, -0.60).normalize();
    const nVec = new THREE.Vector3();
    const tmp = new THREE.Color();

    for (let i = 0; i < vertCount; i++) {
      const x = positions[i * 3];
      const y = positions[i * 3 + 1];
      const z = positions[i * 3 + 2];
      const u = uCoords[i];
      nVec.fromBufferAttribute(normAttr, i).normalize();

      const ny = Math.abs(nVec.y);
      const sunFace = THREE.MathUtils.clamp(nVec.dot(sunDir) * 0.5 + 0.5, 0, 1);
      const mottle = fbm2D(x * 0.08 + 1.7, z * 0.08 - 2.9, 3);
      const outcropNoise = ridgedFbm2D(x * 0.11 - 2.2, z * 0.11 + 3.8, 3);
      const ridgeVal = ridgeMeta[i];
      const gully = gullyMeta[i];

      // 1. Foothill dark conifer belt transitioning into sunlit olive/golden grassy mountain ridges!
      if (y < 2.2) {
        tmp.copy(colFoothillFir).lerp(colGrassShade, THREE.MathUtils.clamp(y / 2.2, 0, 1));
      } else if (y < 14.0) {
        const t = (y - 2.2) / 11.8;
        tmp.copy(colGrassShade).lerp(colGrassSun, THREE.MathUtils.clamp(t * 0.78 + sunFace * 0.34, 0, 1));
      } else {
        tmp.copy(colGrassSun).lerp(colGrassGold, THREE.MathUtils.clamp((y - 12.5) / 12.0, 0, 1));
      }

      // Mottled natural sunlit golden-olive grass patches
      const goldPatch = THREE.MathUtils.smoothstep(mottle, 0.50, 0.80) * 0.34;
      tmp.lerp(colGrassGold, goldPatch * sunFace);

      // 2. Exposed steep rocky cliffs, protruding crag outcrops & eroded pale scree gullies!
      const steepness = THREE.MathUtils.smoothstep(0.86 - ny, 0.0, 0.25);
      const outcropMask = THREE.MathUtils.smoothstep(outcropNoise, 0.65, 0.83) * THREE.MathUtils.smoothstep(0.92 - ny, 0, 0.18);
      if (steepness > 0.01 || outcropMask > 0.01) {
        const rockTone = steepness > 0.55 ? colDarkSlate : colMidRock;
        tmp.lerp(rockTone, Math.min(0.92, Math.max(steepness * 1.15, outcropMask * 0.82)));
      }
      if (gully > 1.1 && u < 0.62) {
        tmp.lerp(colPaleScree, THREE.MathUtils.clamp((gully - 1.1) / 2.2, 0, 0.72));
      }

      // 3. Mid-rear dark slate-and-conifer cliff wall band
      const wallBand = THREE.MathUtils.smoothstep(u, 0.50, 0.64) * (1.0 - THREE.MathUtils.smoothstep(u, 0.76, 0.88));
      if (wallBand > 0.01) {
        const forestRibbon = fbm2D(x * 0.15 + 6.4, z * 0.15 - 4.2, 3);
        const wallCol = forestRibbon > 0.50 && ny > 0.56 ? colFoothillFir : ny < 0.68 ? colDarkSlate : colMidRock;
        tmp.lerp(wallCol, wallBand * 0.84);
      }

      // 4. Outer distant range blends softly into atmospheric alpine blue-gray crags
      const farMix = THREE.MathUtils.smoothstep(u, 0.72, 0.94);
      if (farMix > 0.01) {
        tmp.lerp(ridgeVal > 0.66 ? colPaleScree : colFarCrag, farMix * 0.80);
      }

      const reliefAO = THREE.MathUtils.clamp(0.85 + ridgeVal * 0.22 - gully * 0.035, 0.70, 1.12);
      colors[i * 3] = Math.min(1, tmp.r * reliefAO);
      colors[i * 3 + 1] = Math.min(1, tmp.g * reliefAO);
      colors[i * 3 + 2] = Math.min(1, tmp.b * reliefAO);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const { map, bumpMap } = createMeadowMountainSlopeTextures();
    const mtnMat = new THREE.MeshStandardMaterial({
      map,
      bumpMap,
      bumpScale: 1.35,
      vertexColors: true,
      roughness: 0.93,
      metalness: 0.0,
      flatShading: false,
      side: THREE.FrontSide,
    });
    this.group.add(new THREE.Mesh(geo, mtnMat));

    // Distant sculpted glacial snow peak towering majestically beyond the far northern mountain saddle!
    const snowMassif = createSculptedSnowMountainRange({
      width: 148,
      depth: 38,
      heightScale: 48,
      segX: 120,
      segZ: 36,
      heroOffsetX: 0.12,
      baseY: -4.0,
      fogAffected: false,
      sunDir: new THREE.Vector3(-0.60, 0.56, 0.56),
    });
    snowMassif.position.set(4, 2.5, -148);
    this.group.add(snowMassif);
  }

  /**
   * 3,600 Real 3D Multi-Blade Grass Tufts (1 InstancedMesh draw call, GPU wind ripple waves!)
   * - Dense manicured velvety lawn blades across the playing court (height 8–14cm, staying below the chalk lines visually clean)
   * - Taller lush waving meadow grass outside the court perimeter (height 16–34cm)
   */
  _build3DGrassCarpet() {
    const tuftGeo = createMultiBladeGrassTuftGeometry();
    const grassMat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    });

    const uniforms = this.grassUniforms;
    grassMat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `
        #include <common>
        uniform float uTime;
        uniform float uWindX;
        uniform float uWindZ;
        uniform float uWindAmp;
        `
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float tipBend = transformed.y * transformed.y;
        #ifdef USE_INSTANCING
          vec3 instW = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 instW = vec3(0.0);
        #endif
        float gust = sin(uTime * 2.4 + instW.x * 0.42 + instW.z * 0.34) * 0.65
                   + cos(uTime * 3.8 - instW.x * 0.28 + instW.z * 0.52) * 0.35;
        transformed.x += (uWindX * 0.45 + gust) * uWindAmp * tipBend;
        transformed.z += (uWindZ * 0.45 + gust * 0.6) * uWindAmp * tipBend;
        `
      );
    };

    const innerCount = 14000;
    const outerCount = 4500;
    const totalCount = innerCount + outerCount;
    const im = new THREE.InstancedMesh(tuftGeo, grassMat, totalCount);
    im.frustumCulled = false;

    const dummy = new THREE.Object3D();
    const tintPalette = [0xffffff, 0xf4ffdc, 0xe8fbc4, 0xdff5b2, 0xf8ffe6];
    const col = new THREE.Color();

    // 1. 14,000 ultra-fine, tiny short grass micro-tufts (2.4–3.6cm!) blanketing the entire court & apron evenly!
    for (let i = 0; i < innerCount; i++) {
      const gx = (Math.random() - 0.5) * 23.0;
      const gz = (Math.random() - 0.5) * 31.0;
      const inCourt = Math.abs(gx) < COURT.HALF_WIDTH + 0.35 && Math.abs(gz) < COURT.HALF_LENGTH + 0.35;
      const scaleH = inCourt ? 0.025 + Math.random() * 0.012 : 0.028 + Math.random() * 0.014;
      const scaleW = 0.72 + Math.random() * 0.32;
      dummy.position.set(gx, 0.002, gz);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      dummy.scale.set(scaleW, scaleH, scaleW);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
      col.setHex(tintPalette[i % tintPalette.length]);
      im.setColorAt(i, col);
    }

    // 2. 4,500 fine short grass micro-tufts extending evenly out to the wooden ranch fence & woodland
    for (let i = 0; i < outerCount; i++) {
      let gx = (Math.random() - 0.5) * 46;
      let gz = (Math.random() - 0.5) * 54;
      if (Math.abs(gx) < 10.8 && Math.abs(gz) < 14.8) {
        gx = (gx < 0 ? -1 : 1) * (11.0 + Math.random() * 11);
      }
      const scaleH = 0.032 + Math.random() * 0.022;
      const scaleW = 0.85 + Math.random() * 0.35;
      dummy.position.set(gx, 0.0, gz);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      dummy.scale.set(scaleW, scaleH, scaleW);
      dummy.updateMatrix();
      im.setMatrixAt(innerCount + i, dummy.matrix);
      col.setHex(tintPalette[(i + 2) % tintPalette.length]);
      im.setColorAt(innerCount + i, col);
    }

    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    this.group.add(im);

    // 3. Delicate fine white painted turf micro-blades gently blending along the court lines
    const whiteTuftGeo = createMultiBladeGrassTuftGeometry(true);
    const lineBladeCount = 700;
    const whiteIm = new THREE.InstancedMesh(whiteTuftGeo, grassMat, lineBladeCount);
    whiteIm.frustumCulled = false;
    const lineSegments = [
      [-COURT.HALF_WIDTH, -COURT.HALF_LENGTH, -COURT.HALF_WIDTH, COURT.HALF_LENGTH],
      [COURT.HALF_WIDTH, -COURT.HALF_LENGTH, COURT.HALF_WIDTH, COURT.HALF_LENGTH],
      [-COURT.HALF_WIDTH, -COURT.HALF_LENGTH, COURT.HALF_WIDTH, -COURT.HALF_LENGTH],
      [-COURT.HALF_WIDTH, COURT.HALF_LENGTH, COURT.HALF_WIDTH, COURT.HALF_LENGTH],
      [-COURT.HALF_WIDTH, 0, COURT.HALF_WIDTH, 0],
      [-COURT.HALF_WIDTH, -COURT.ATTACK_LINE, COURT.HALF_WIDTH, -COURT.ATTACK_LINE],
      [-COURT.HALF_WIDTH, COURT.ATTACK_LINE, COURT.HALF_WIDTH, COURT.ATTACK_LINE],
    ];
    for (let i = 0; i < lineBladeCount; i++) {
      const seg = lineSegments[i % lineSegments.length];
      const t = Math.random();
      const gx = THREE.MathUtils.lerp(seg[0], seg[2], t) + (Math.random() - 0.5) * 0.08;
      const gz = THREE.MathUtils.lerp(seg[1], seg[3], t) + (Math.random() - 0.5) * 0.08;
      dummy.position.set(gx, 0.008, gz);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      dummy.scale.set(0.75 + Math.random() * 0.25, 0.026 + Math.random() * 0.011, 0.75 + Math.random() * 0.25);
      dummy.updateMatrix();
      whiteIm.setMatrixAt(i, dummy.matrix);
    }
    whiteIm.instanceMatrix.needsUpdate = true;
    this.group.add(whiteIm);
  }

  _buildWoodFenceAndForest() {
    // Rustic Wooden Ranch Fence (木柵欄) enclosing the outdoor field
    const woodMat = createCelMaterial({ color: 0x854d27, bands: 2, shadowTint: 0x3f2210 });
    const fx = 11.4;
    const fz = 15.2;

    [-fx, fx].forEach((x) => {
      [0.45, 0.92].forEach((ry) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.11, fz * 2), woodMat);
        rail.position.set(x, ry, 0);
        this.group.add(rail);
      });
      for (let z = -fz; z <= fz + 0.1; z += 3.04) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.25, 0.16), woodMat);
        post.position.set(x, 0.625, z);
        this.group.add(post);
      }
    });
    [-fz, fz].forEach((z) => {
      [0.45, 0.92].forEach((ry) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(fx * 2, 0.11, 0.1), woodMat);
        rail.position.set(0, ry, z);
        this.group.add(rail);
      });
      for (let x = -fx; x <= fx + 0.1; x += 2.85) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.25, 0.16), woodMat);
        post.position.set(x, 0.625, z);
        this.group.add(post);
      }
    });

    // Natural Surrounding Countryside Woodland (photo-accurate lush broadleaf trees + pine trees!)
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
      const dist = 20 + (i % 3) * 6.5;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      if (i % 3 === 0) {
        const pine = createPineTree(8.4 + (i % 4) * 1.4, 0xdaf4c8);
        pine.position.set(tx, 0, tz);
        pine.rotation.y = Math.random() * Math.PI * 2;
        this.group.add(pine);
      } else {
        const t = createBroadleafTree(0.95 + (i % 3) * 0.18, { isNight: false });
        t.position.set(tx, 0, tz);
        t.rotation.y = Math.random() * Math.PI * 2;
        this.group.add(t);
      }
    }
  }

  _buildScoreboard() {
    this.sb = createSharedScoreboardCanvas();
    const wood = createCelMaterial({ color: 0x78350f, bands: 2 });
    const board = new THREE.Group();
    board.position.set(7.8, 2.1, -0.5);
    board.rotation.y = -Math.PI / 2;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 0.18), wood);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.15, 1.0), new THREE.MeshBasicMaterial({ map: this.sb.tex }));
    screen.position.z = 0.1;
    [-1.2, 1.2].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.1, 7), wood);
      leg.position.set(lx, -1.05, 0);
      board.add(leg);
    });
    board.add(frame, screen);
    this.group.add(board);
    this.updateScoreboard3D(0, 0, 'WILD MEADOW', 0, 0);
  }

  updateScoreboard3D(pScore, oScore, label = 'WILD MEADOW', pSets = 0, oSets = 0) {
    this.sb.draw(pScore, oScore, label, pSets, oSets, '#4ade80');
  }

  triggerNetWobble(impactPos = null) {
    this.net.trigger(impactPos);
  }

  triggerCrowdCheer() {}

  update(dt, env = null) {
    this.elapsed += dt;
    this.net.update(dt);
    this.birds.update(dt, this.elapsed);
    this.windIndicator.update(this.elapsed, env?.windVec);

    // Feed live wind vector into GPU 3D grass ripple shader & subtle plush shell wind shimmer!
    this.grassUniforms.uTime.value = this.elapsed;
    this.grassUniforms.uWindX.value = env?.windVec ? env.windVec.x : 0.35;
    this.grassUniforms.uWindZ.value = env?.windVec ? env.windVec.z : 0.12;
    this.grassUniforms.uWindAmp.value = env ? 0.035 + env.windSpeed * 0.022 : 0.04;

    if (this.turfShellLayers.length) {
      const windSway = (0.0012 + (env ? env.windSpeed * 0.0005 : 0)) * Math.sin(this.elapsed * 2.1);
      for (const sh of this.turfShellLayers) {
        sh.tex.offset.set(windSway * sh.hFrac * sh.hFrac, windSway * 0.6 * sh.hFrac * sh.hFrac);
      }
    }
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
