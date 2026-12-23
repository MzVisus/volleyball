import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';

/**
 * Venue #1: AnimeVolleyballGym (熱血動漫風室內體育館 — 全國大賽氛圍)
 * Modular venue class mounted inside a single `this.group` so future venues
 * (Beach, Sunset Park, Nationals Dome, etc.) can be swapped cleanly!
 */

function createGlossyHardwoodTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f28c24';
  ctx.fillRect(0, 0, 512, 512);

  // Vivid anime orange-amber maple gym planks with crisp inked joints
  const plankH = 16;
  for (let y = 0; y < 512; y += plankH) {
    for (let x = 0; x < 512; x += 128) {
      const shade = (Math.random() - 0.5) * 24;
      const r = Math.min(255, Math.max(0, 246 + shade * 0.6));
      const g = Math.min(255, Math.max(0, 146 + shade * 0.78));
      const b = Math.min(255, Math.max(0, 42 + shade * 0.45));
      ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
      const offset = ((y / plankH) % 2) * 64;
      ctx.fillRect((x + offset) % 512, y, 128, plankH - 1);

      // Stylized anime wood-grain streak
      ctx.fillStyle = 'rgba(175, 68, 10, 0.16)';
      ctx.fillRect((x + offset + 10) % 512, y + 5, 92, 2);

      // Plank vertical seam
      ctx.fillStyle = 'rgba(110, 40, 6, 0.42)';
      ctx.fillRect((x + offset) % 512, y, 2, plankH);
    }
    ctx.fillStyle = 'rgba(100, 36, 6, 0.44)';
    ctx.fillRect(0, y + plankH - 2, 512, 2);
  }

  // Crisp Anime Cel-Shaded Glossy Hardwood Specular Highlight Streaks (斜向反光高光線條!)
  ctx.save();
  ctx.translate(256, 256);
  ctx.rotate(-0.42);
  const streaks = [
    { y: -155, h: 16, a: 0.14 },
    { y: -130, h: 6, a: 0.22 },
    { y: 40, h: 22, a: 0.12 },
    { y: 72, h: 7, a: 0.2 },
    { y: 185, h: 12, a: 0.13 },
  ];
  streaks.forEach((s) => {
    ctx.fillStyle = `rgba(255, 248, 214, ${s.a})`;
    ctx.fillRect(-420, s.y, 840, s.h);
  });
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNetTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.88)';
  ctx.lineWidth = 2.2;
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
  tex.repeat.set(10, 2);
  return tex;
}

// Official alternating Red & White striped Antenna texture (紅白相間標誌竿!)
function createAntennaTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const stripes = 18;
  const h = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#ef4444' : '#ffffff';
    ctx.fillRect(0, i * h, 32, h + 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Soft feathered Volumetric God Ray shaft texture (no hard rectangle edges!)
function createGodRayTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const hGrad = ctx.createLinearGradient(0, 0, 128, 0);
  hGrad.addColorStop(0, 'rgba(255, 224, 150, 0)');
  hGrad.addColorStop(0.28, 'rgba(255, 232, 172, 0.55)');
  hGrad.addColorStop(0.5, 'rgba(255, 245, 205, 0.85)');
  hGrad.addColorStop(0.72, 'rgba(255, 232, 172, 0.55)');
  hGrad.addColorStop(1, 'rgba(255, 224, 150, 0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, 128, 256);

  // Fade vertically from sunlit window (top) down to court floor (bottom)
  ctx.globalCompositeOperation = 'destination-in';
  const vGrad = ctx.createLinearGradient(0, 0, 0, 256);
  vGrad.addColorStop(0, 'rgba(255,255,255,0.95)');
  vGrad.addColorStop(0.55, 'rgba(255,255,255,0.45)');
  vGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 128, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// High-school tournament balcony cheer banner texture ("飛べ", "一球入魂", "全國大賽")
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
  ctx.font = '900 58px "Noto Sans TC", "Segoe UI", sans-serif';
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
    this.displayName = '全國大賽室內體育館';
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.netMesh = null;
    this.netBasePos = null;
    this.netRippleTimer = 0;
    this.netRippleOrigin = new THREE.Vector2(0, 0);
    this.netWidth = COURT.WIDTH + 0.6;

    this.scoreboardCanvas = null;
    this.scoreboardCtx = null;
    this.scoreboardTex = null;

    this.dustPoints = null;
    this.dustVelocities = null;

    this.crowdMembers = [];
    this.crowdCheerTimer = 0;
    this.crowdCheerIntensity = 0;
    this.elapsed = 0;

    this._buildLightingAndAtmosphere();
    this._buildGymArchitecture();
    this._buildCourtFloor();
    this._buildDynamicNet();
    this._buildCourtSideFurniture();
    this._buildLEDScoreboards();
    this._buildFloatingDustMotes();
    this._buildAnimeCrowd();
  }

  _buildLightingAndAtmosphere() {
    this.scene.background = new THREE.Color(0x233452);
    this.scene.fog = new THREE.Fog(0x263859, 32, 66);

    const hemi = new THREE.HemisphereLight(0xfff1d0, 0x263864, 0.94);
    this.group.add(hemi);

    // Warm afternoon sunlight pouring diagonally from upper-left clerestory windows!
    const sunLight = new THREE.DirectionalLight(0xffdca0, 2.08);
    sunLight.position.set(-15.5, 14.5, 6.5);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 44;
    sunLight.shadow.camera.left = -14;
    sunLight.shadow.camera.right = 14;
    sunLight.shadow.camera.top = 15;
    sunLight.shadow.camera.bottom = -15;
    sunLight.shadow.bias = -0.0005;
    this.group.add(sunLight);

    const coolFill = new THREE.DirectionalLight(0x93c5fd, 0.42);
    coolFill.position.set(13, 9, -10);
    this.group.add(coolFill);

    // Overhead gymnasium fluorescent light fixtures (catch subtle Bloom glow!)
    const fixtureMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    const trussMat = createCelMaterial({ color: 0x24344d, bands: 2, rimStrength: 0.08 });
    [-6.5, 0, 6.5].forEach((z) => {
      // Steel roof truss beam
      const beam = new THREE.Mesh(new THREE.BoxGeometry(33, 0.34, 0.32), trussMat);
      beam.position.set(0, 12.1, z);
      this.group.add(beam);

      [-4.2, 4.2].forEach((x) => {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 0.72), fixtureMat);
        lamp.position.set(x, 11.4, z);
        addInvertedHullOutline(lamp, { color: 0x0b0f19, thickness: 0.03, distanceScale: 0 });
        this.group.add(lamp);
      });
    });

    // Row of 5 High Clerestory Sunlight Windows along Left Gym Wall + Soft Volumetric God Rays!
    const windowGlowMat = new THREE.MeshBasicMaterial({ color: 0xfff0c4 });
    const mullionMat = createCelMaterial({ color: 0x1e293b, bands: 2, rimStrength: 0.1 });
    const rayTex = createGodRayTexture();
    const rayMat = new THREE.MeshBasicMaterial({
      map: rayTex,
      transparent: true,
      opacity: 0.20,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    [-12, -6, 0, 6, 12].forEach((z) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.5, 4.2), windowGlowMat);
      win.position.set(-16.18, 9.5, z);
      this.group.add(win);

      // Window frame & center mullion bar
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 4.5), mullionMat);
      sill.position.set(-16.08, 8.2, z);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.55, 0.12), mullionMat);
      bar.position.set(-16.06, 9.5, z);
      this.group.add(sill, bar);

      // Layered slanted volumetric God Ray shafts streaming diagonally onto the court!
      const rayA = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 21.5), rayMat);
      rayA.position.set(-8.6, 5.2, z + 1.2);
      rayA.rotation.y = Math.PI / 2;
      rayA.rotation.x = -0.82;
      this.group.add(rayA);

      const rayB = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 20.5), rayMat);
      rayB.position.set(-8.6, 5.2, z + 1.2);
      rayB.rotation.y = Math.PI / 2 + 0.35;
      rayB.rotation.x = -0.82;
      this.group.add(rayB);
    });
  }

  _buildGymArchitecture() {
    // Deep Ocean-Blue Cel-Shaded Out-of-Bounds Surround (maximum contrast against warm orange court!)
    const surroundGeo = new THREE.PlaneGeometry(42, 52);
    const surroundMat = createCelMaterial({
      color: 0x0e3a66,
      bands: 2,
      shadowTint: 0x162447,
      highlightBoost: 1.06,
      rimStrength: 0.0,
      specStrength: 0.04,
    });
    const surround = new THREE.Mesh(surroundGeo, surroundMat);
    surround.rotation.x = -Math.PI / 2;
    surround.position.y = -0.022;
    surround.receiveShadow = true;
    this.group.add(surround);

    // Gymnasium Walls (Warm Slate Plaster)
    const wallMat = createCelMaterial({
      color: 0x4b5e7c,
      bands: 2,
      shadowTint: 0x2c3b59,
      highlightBoost: 1.08,
      rimStrength: 0.04,
      specStrength: 0.0,
    });
    const backWall1 = new THREE.Mesh(new THREE.BoxGeometry(42, 14.5, 0.5), wallMat);
    backWall1.position.set(0, 7.25, -22);
    const backWall2 = new THREE.Mesh(new THREE.BoxGeometry(42, 14.5, 0.5), wallMat);
    backWall2.position.set(0, 7.25, 22);
    const sideWall1 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 14.5, 44), wallMat);
    sideWall1.position.set(-16.5, 7.25, 0);
    const sideWall2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 14.5, 44), wallMat);
    sideWall2.position.set(16.5, 7.25, 0);
    this.group.add(backWall1, backWall2, sideWall1, sideWall2);

    // Tiered Bleacher Stands + Safety Railings + Tournament Cheer Banners on Left, Right & Far End!
    const standMat = createCelMaterial({ color: 0x3b4d6b, bands: 2, rimStrength: 0.12 });
    const railMetalMat = createCelMaterial({ color: 0xe2e8f0, bands: 2, rimStrength: 0.35 });
    const barrierMat = createCelMaterial({ color: 0x0ea5e9, bands: 2, rimStrength: 0.22 });

    // Left & Right Sideline Stands (5 tiers!)
    [-1, 1].forEach((side) => {
      for (let tier = 0; tier < 5; tier++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.58, 26), standMat);
        step.position.set(side * (10.5 + tier * 1.1), 0.32 + tier * 0.58, 0);
        addInvertedHullOutline(step, { color: 0x0b0f19, thickness: 0.024, distanceScale: 0.001 });
        this.group.add(step);
      }

      // Front metallic safety railing bar + stanchion posts along tier 0!
      const railX = side * 9.85;
      const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 26, 8), railMetalMat);
      topRail.rotation.x = Math.PI / 2;
      topRail.position.set(railX, 1.32, 0);
      addInvertedHullOutline(topRail, { color: 0x090d16, thickness: 0.01, distanceScale: 0.001 });
      this.group.add(topRail);

      for (let z = -12; z <= 12; z += 4) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.32, 8), railMetalMat);
        post.position.set(railX, 0.66, z);
        this.group.add(post);
      }

      // Court-side Sponsor/Tournament Barrier Board
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.84, 21), barrierMat);
      board.position.set(side * 8.5, 0.42, 0);
      addInvertedHullOutline(board, { color: 0x090d16, thickness: 0.022, distanceScale: 0.001 });
      this.group.add(board);
    });

    // Far-End Raised Balcony Stands (behind opponent baseline!)
    for (let tier = 0; tier < 4; tier++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(20, 0.62, 1.15), standMat);
      step.position.set(0, 1.35 + tier * 0.62, -16.8 - tier * 1.1);
      addInvertedHullOutline(step, { color: 0x0b0f19, thickness: 0.024, distanceScale: 0.001 });
      this.group.add(step);
    }
    const endRail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 20, 8), railMetalMat);
    endRail.rotation.z = Math.PI / 2;
    endRail.position.set(0, 2.25, -16.1);
    this.group.add(endRail);

    // National Championship Hanging Cheer Banners!
    const banners = [
      { text: '飛べ  FLY HIGH', bg: '#0f172a', fg: '#ffffff', acc: '#f97316', pos: [-9.8, 0.85, -5.5], rotY: Math.PI / 2 },
      { text: '一球入魂', bg: '#f97316', fg: '#0f172a', acc: '#ffffff', pos: [-9.8, 0.85, 5.5], rotY: Math.PI / 2 },
      { text: '全國大賽  NATIONALS', bg: '#0284c7', fg: '#ffffff', acc: '#facc15', pos: [0, 1.68, -16.05], rotY: 0 },
    ];
    banners.forEach((b) => {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 1.25),
        new THREE.MeshBasicMaterial({ map: createBannerTexture(b.text, b.bg, b.fg, b.acc), side: THREE.DoubleSide })
      );
      mesh.position.set(...b.pos);
      mesh.rotation.y = b.rotY;
      this.group.add(mesh);
    });
  }

  _buildCourtFloor() {
    // 18m x 9m Warm Glossy Anime Orange Hardwood Slab with Cel Shader + Bold Black Outline!
    const courtGeo = new THREE.BoxGeometry(COURT.WIDTH + 0.18, 0.04, COURT.LENGTH + 0.18);
    const courtMat = createCelMaterial({
      map: createGlossyHardwoodTexture(),
      bands: 3,
      shadowTint: 0x4b3d6e,
      highlightBoost: 1.14,
      rimStrength: 0.0,
      specStrength: 0.20,
      specThreshold: 0.93,
    });
    const courtMesh = new THREE.Mesh(courtGeo, courtMat);
    courtMesh.position.y = -0.02;
    courtMesh.receiveShadow = true;
    addInvertedHullOutline(courtMesh, { color: 0x090d16, thickness: 0.035, distanceScale: 0.001 });
    this.group.add(courtMesh);

    // Front 3m attack zone warm vivid highlight
    const frontGeo = new THREE.PlaneGeometry(COURT.WIDTH, COURT.ATTACK_LINE * 2);
    const frontMat = new THREE.MeshBasicMaterial({
      color: 0xff6b00,
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
    });
    const frontZone = new THREE.Mesh(frontGeo, frontMat);
    frontZone.rotation.x = -Math.PI / 2;
    frontZone.position.y = 0.003;
    this.group.add(frontZone);

    // Vivid Pure White Boundary Lines & 3m Attack Lines!
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const addLine = (w, l, x, z) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), lineMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.007, z);
      this.group.add(m);
    };

    const lw = 0.078;
    addLine(COURT.WIDTH + lw, lw, 0, -COURT.HALF_LENGTH);
    addLine(COURT.WIDTH + lw, lw, 0, COURT.HALF_LENGTH);
    addLine(lw, COURT.LENGTH, -COURT.HALF_WIDTH, 0);
    addLine(lw, COURT.LENGTH, COURT.HALF_WIDTH, 0);
    addLine(COURT.WIDTH, lw, 0, 0);
    addLine(COURT.WIDTH, lw, 0, COURT.ATTACK_LINE);
    addLine(COURT.WIDTH, lw, 0, -COURT.ATTACK_LINE);
  }

  _buildDynamicNet() {
    const netHeightSpan = COURT.NET_HEIGHT - COURT.NET_BOTTOM;
    const netWidth = this.netWidth;

    // High-subdivision net mesh for real travelling 3D impact wave ripples!
    const netGeo = new THREE.PlaneGeometry(netWidth, netHeightSpan, 30, 8);
    this.netBasePos = new Float32Array(netGeo.attributes.position.array);
    const netMat = new THREE.MeshStandardMaterial({
      map: createNetTexture(),
      transparent: true,
      side: THREE.DoubleSide,
      roughness: 0.75,
      alphaTest: 0.05,
    });
    this.netMesh = new THREE.Mesh(netGeo, netMat);
    this.netMesh.position.set(0, COURT.NET_BOTTOM + netHeightSpan / 2, 0);
    this.group.add(this.netMesh);

    // Top white canvas tape (flush with 2.50m side poles!)
    const topTape = new THREE.Mesh(
      new THREE.BoxGeometry(netWidth, 0.08, 0.048),
      createCelMaterial({ color: 0xffffff, bands: 2, rimStrength: 0.15, specStrength: 0.1 })
    );
    topTape.position.set(0, COURT.NET_HEIGHT - 0.04, 0);
    addInvertedHullOutline(topTape, { color: 0x090d16, thickness: 0.012, distanceScale: 0.0012 });
    this.group.add(topTape);

    // Bottom tape
    const botTape = new THREE.Mesh(
      new THREE.BoxGeometry(netWidth, 0.05, 0.036),
      createCelMaterial({ color: 0xf1f5f9, bands: 2, rimStrength: 0.1 })
    );
    botTape.position.set(0, COURT.NET_BOTTOM, 0);
    addInvertedHullOutline(botTape, { color: 0x090d16, thickness: 0.01, distanceScale: 0.001 });
    this.group.add(botTape);

    // Cel-Shaded Side Poles + Padded Protectors + Official Red-and-White Striped Antennas!
    const poleMat = createCelMaterial({
      color: 0x0ea5e9,
      bands: 3,
      shadowTint: 0x1e3a6e,
      rimStrength: 0.45,
      specStrength: 0.25,
    });
    const padMat = createCelMaterial({ color: 0xf97316, bands: 2, rimStrength: 0.3 });
    const antennaMat = createCelMaterial({ map: createAntennaTexture(), bands: 2, rimStrength: 0.25 });
    const poleH = COURT.NET_HEIGHT;

    [-1, 1].forEach((side) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, poleH, 16), poleMat);
      pole.position.set(side * (COURT.HALF_WIDTH + 0.55), poleH / 2, 0);
      pole.castShadow = true;
      addInvertedHullOutline(pole, { color: 0x090d16, thickness: 0.018, distanceScale: 0.002 });
      this.group.add(pole);

      // Padded pole guard sleeve
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.55, 14), padMat);
      pad.position.set(side * (COURT.HALF_WIDTH + 0.55), 0.78, 0);
      addInvertedHullOutline(pad, { color: 0x090d16, thickness: 0.016, distanceScale: 0.0018 });
      this.group.add(pad);

      // Official Red-and-White Striped Sideline Antenna sticking 0.8m above net!
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.8, 12), antennaMat);
      ant.position.set(side * COURT.HALF_WIDTH, COURT.NET_BOTTOM + 0.9, 0);
      addInvertedHullOutline(ant, { color: 0x090d16, thickness: 0.007, distanceScale: 0.001 });
      this.group.add(ant);
    });
  }

  _buildCourtSideFurniture() {
    const tableWoodMat = createCelMaterial({ color: 0xd97706, bands: 2, rimStrength: 0.25 });
    const skirtMat = createCelMaterial({ color: 0x0f172a, bands: 2, rimStrength: 0.2 });
    const steelMat = createCelMaterial({ color: 0xcbd5e1, bands: 2, rimStrength: 0.3 });
    const orangeAccent = createCelMaterial({ color: 0xf97316, bands: 2, rimStrength: 0.3 });
    const blueAccent = createCelMaterial({ color: 0x0284c7, bands: 2, rimStrength: 0.3 });

    // 1. Official Scorer's Table along Right Sideline (場邊記分台!)
    const scorerTable = new THREE.Group();
    scorerTable.position.set(6.85, 0, 0);
    const tTop = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 3.2), tableWoodMat);
    tTop.position.y = 0.78;
    addInvertedHullOutline(tTop, { color: 0x090d16, thickness: 0.015, distanceScale: 0.001 });
    const tSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.74, 3.12), skirtMat);
    tSkirt.position.y = 0.37;
    addInvertedHullOutline(tSkirt, { color: 0x090d16, thickness: 0.016, distanceScale: 0.001 });
    scorerTable.add(tTop, tSkirt);
    this.group.add(scorerTable);

    // 2. Elevated Referee Stand along Left Net Pole (裁判高台!)
    const refStand = new THREE.Group();
    refStand.position.set(-5.65, 0, 0);
    const platform = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.72), steelMat);
    platform.position.y = 1.25;
    addInvertedHullOutline(platform, { color: 0x090d16, thickness: 0.014, distanceScale: 0.001 });
    const refGuard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.95, 0.72), orangeAccent);
    refGuard.position.set(0.34, 1.72, 0);
    addInvertedHullOutline(refGuard, { color: 0x090d16, thickness: 0.012, distanceScale: 0.001 });
    refStand.add(platform, refGuard);
    [[-0.3, -0.3], [-0.3, 0.3], [0.3, -0.3], [0.3, 0.3]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.25, 8), steelMat);
      leg.position.set(lx, 0.625, lz);
      refStand.add(leg);
    });
    this.group.add(refStand);

    // 3. Two Team Substitute Benches (替補席長椅 — Orange-Black Home vs Blue-White Away!)
    const makeBench = (zPos, accentMat) => {
      const bench = new THREE.Group();
      bench.position.set(7.05, 0, zPos);

      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 4.4), tableWoodMat);
      seat.position.y = 0.46;
      addInvertedHullOutline(seat, { color: 0x090d16, thickness: 0.014, distanceScale: 0.001 });
      const backRest = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.38, 4.4), accentMat);
      backRest.position.set(0.24, 0.72, 0);
      addInvertedHullOutline(backRest, { color: 0x090d16, thickness: 0.013, distanceScale: 0.001 });
      bench.add(seat, backRest);

      [-1.85, 0, 1.85].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.08), steelMat);
        leg.position.set(0, 0.23, lz);
        bench.add(leg);
      });

      // Court-side sports drink bottles!
      [-1.1, -0.85, 0.9].forEach((bz) => {
        const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 8), accentMat);
        bottle.position.set(-0.42, 0.12, bz);
        addInvertedHullOutline(bottle, { color: 0x090d16, thickness: 0.008, distanceScale: 0 });
        bench.add(bottle);
      });
      return bench;
    };

    this.group.add(makeBench(4.7, orangeAccent));  // 我方橘黑隊替補席
    this.group.add(makeBench(-4.7, blueAccent));   // 敵方藍白隊替補席
  }

  _buildLEDScoreboards() {
    this.scoreboardCanvas = document.createElement('canvas');
    this.scoreboardCanvas.width = 640;
    this.scoreboardCanvas.height = 200;
    this.scoreboardCtx = this.scoreboardCanvas.getContext('2d');
    this.scoreboardTex = new THREE.CanvasTexture(this.scoreboardCanvas);
    this.scoreboardTex.colorSpace = THREE.SRGBColorSpace;

    const frameMat = createCelMaterial({ color: 0x0f172a, bands: 2, rimStrength: 0.2 });
    const screenMat = new THREE.MeshBasicMaterial({ map: this.scoreboardTex });

    // 1. Giant Wall-Mounted Nationals LED Scoreboard (far end wall)
    const wallFrame = new THREE.Mesh(new THREE.BoxGeometry(8.4, 2.7, 0.34), frameMat);
    wallFrame.position.set(0, 7.2, -21.2);
    addInvertedHullOutline(wallFrame, { color: 0x090d16, thickness: 0.04, distanceScale: 0 });
    const wallScreen = new THREE.Mesh(new THREE.PlaneGeometry(7.9, 2.35), screenMat);
    wallScreen.position.set(0, 7.2, -21.0);
    this.group.add(wallFrame, wallScreen);

    // 2. Court-Side LED Tabletop Scoreboard right on top of the Scorer's Table!
    const tableBoard = new THREE.Group();
    tableBoard.position.set(6.85, 1.38, 0);
    tableBoard.rotation.y = -Math.PI / 2;
    const tFrame = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.88, 0.18), frameMat);
    addInvertedHullOutline(tFrame, { color: 0x090d16, thickness: 0.018, distanceScale: 0.001 });
    const tScreen = new THREE.Mesh(new THREE.PlaneGeometry(2.18, 0.74), screenMat);
    tScreen.position.z = 0.1;
    tableBoard.add(tFrame, tScreen);
    this.group.add(tableBoard);

    this.updateScoreboard3D(0, 0, 'NATIONALS 3v3', 0, 0);
  }

  updateScoreboard3D(playerScore, oppScore, label = 'NATIONALS 3v3', playerSets = 0, oppSets = 0) {
    const ctx = this.scoreboardCtx;
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, 640, 200);

    // Glowing neon border frame
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 628, 188);

    // Top Header + Set Indicator
    ctx.fillStyle = '#facc15';
    ctx.font = '900 22px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${label}   •   SET  ${playerSets} - ${oppSets}`, 320, 36);

    // Home Team (熱血橘黑)
    ctx.fillStyle = '#f97316';
    ctx.font = '900 26px "Segoe UI", sans-serif';
    ctx.fillText('ORANGE (YOU)', 148, 76);
    ctx.fillStyle = '#ffedd5';
    ctx.font = '900 84px monospace';
    ctx.fillText(String(playerScore).padStart(2, '0'), 148, 160);

    // Center Divider Colon
    ctx.fillStyle = '#facc15';
    ctx.font = '900 62px monospace';
    ctx.fillText(':', 320, 152);

    // Away Team (冷酷藍白)
    ctx.fillStyle = '#38bdf8';
    ctx.font = '900 26px "Segoe UI", sans-serif';
    ctx.fillText('BLUE (AI)', 492, 76);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '900 84px monospace';
    ctx.fillText(String(oppScore).padStart(2, '0'), 492, 160);

    this.scoreboardTex.needsUpdate = true;
  }

  _buildFloatingDustMotes() {
    // 160 golden sunlit floating dust motes drifting through the afternoon God Rays!
    const count = 160;
    const positions = new Float32Array(count * 3);
    this.dustVelocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = -14 + Math.random() * 24;
      positions[i * 3 + 1] = 0.6 + Math.random() * 10.2;
      positions[i * 3 + 2] = -15 + Math.random() * 30;

      this.dustVelocities[i * 3] = 0.08 + Math.random() * 0.14;
      this.dustVelocities[i * 3 + 1] = 0.04 + Math.random() * 0.11;
      this.dustVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.12;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe8a3,
      size: 0.11,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.group.add(this.dustPoints);
  }

  _buildAnimeCrowd() {
    // Stylized Anime Crowd Silhouettes across Left, Right & Far-End stands!
    const silhouetteColors = [0x151e34, 0x1e293b, 0x262142, 0x172554, 0x2b1d2e];
    const cheerColors = [0xf97316, 0x38bdf8, 0xfacc15];
    const headGeo = new THREE.SphereGeometry(0.16, 8, 8);
    const bodyGeo = new THREE.BoxGeometry(0.42, 0.58, 0.24);
    const armGeo = new THREE.BoxGeometry(0.11, 0.44, 0.11);
    const stickGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.34, 6);

    const silhouetteMats = silhouetteColors.map(
      (c) => createCelMaterial({ color: c, bands: 2, shadowTint: 0x0b0f19, rimStrength: 0.38, rimColor: 0xffe0a3 })
    );
    const cheerMats = cheerColors.map((c) => new THREE.MeshBasicMaterial({ color: c }));

    const spawnSpectator = (x, y, z, faceYaw, teamBias) => {
      const person = new THREE.Group();
      const mat = silhouetteMats[Math.floor(Math.random() * silhouetteMats.length)];

      const torso = new THREE.Mesh(bodyGeo, mat);
      torso.position.y = 0.32;
      const head = new THREE.Mesh(headGeo, mat);
      head.position.y = 0.78;

      const lArm = new THREE.Group();
      lArm.position.set(-0.27, 0.55, 0);
      const lArmMesh = new THREE.Mesh(armGeo, mat);
      lArmMesh.position.y = -0.18;
      lArm.add(lArmMesh);

      const rArm = new THREE.Group();
      rArm.position.set(0.27, 0.55, 0);
      const rArmMesh = new THREE.Mesh(armGeo, mat);
      rArmMesh.position.y = -0.18;
      rArm.add(rArmMesh);

      // Give ~35% of spectators glowing anime cheer sticks!
      if (Math.random() < 0.35) {
        const sMat = cheerMats[teamBias >= 0 ? teamBias : Math.floor(Math.random() * cheerMats.length)];
        const stick = new THREE.Mesh(stickGeo, sMat);
        stick.position.set(0, -0.42, 0.04);
        rArm.add(stick);
      }

      person.add(torso, head, lArm, rArm);
      person.position.set(x, y, z);
      person.rotation.y = faceYaw;
      this.group.add(person);

      this.crowdMembers.push({
        group: person,
        lArm,
        rArm,
        baseY: y,
        phase: Math.random() * Math.PI * 2,
        speed: 1.8 + Math.random() * 1.2,
      });
    };

    // Populate Left & Right Bleacher Stands
    [-1, 1].forEach((side) => {
      for (let tier = 0; tier < 5; tier++) {
        const x = side * (10.5 + tier * 1.1);
        const y = 0.62 + tier * 0.58;
        for (let z = -11.5; z <= 11.5; z += 1.65) {
          if (Math.random() < 0.42) continue; // Natural anime crowd spacing
          const jitterZ = (Math.random() - 0.5) * 0.55;
          const teamBias = z > 0 ? 0 : 1; // Orange supporters on home half, Blue supporters on away half!
          spawnSpectator(x, y, z + jitterZ, side === -1 ? Math.PI / 2 : -Math.PI / 2, teamBias);
        }
      }
    });

    // Populate Far-End Balcony Stands
    for (let tier = 0; tier < 4; tier++) {
      const z = -16.8 - tier * 1.1;
      const y = 1.66 + tier * 0.62;
      for (let x = -8.5; x <= 8.5; x += 1.75) {
        if (Math.random() < 0.35) continue;
        spawnSpectator(x + (Math.random() - 0.5) * 0.45, y, z, 0, -1);
      }
    }
  }

  triggerNetWobble(impactPos = null) {
    this.netRippleTimer = 1.25;
    if (impactPos) {
      const netCenterY = (COURT.NET_HEIGHT + COURT.NET_BOTTOM) * 0.5;
      this.netRippleOrigin.set(
        THREE.MathUtils.clamp(impactPos.x, -this.netWidth * 0.48, this.netWidth * 0.48),
        THREE.MathUtils.clamp(impactPos.y - netCenterY, -0.45, 0.45)
      );
    } else {
      this.netRippleOrigin.set(0, 0.15);
    }
  }

  triggerCrowdCheer(intensity = 1.0) {
    this.crowdCheerTimer = Math.max(this.crowdCheerTimer, 1.85 + intensity * 0.75);
    this.crowdCheerIntensity = Math.min(1.5, Math.max(this.crowdCheerIntensity, intensity));
  }

  update(dt) {
    this.elapsed += dt;

    // 1. Travelling 3D Vertex-Wave Ripple along the Volleyball Net!
    if (this.netMesh && this.netBasePos) {
      const posAttr = this.netMesh.geometry.attributes.position;
      const arr = posAttr.array;
      const halfW = this.netWidth * 0.5;

      if (this.netRippleTimer > 0.001) {
        this.netRippleTimer = Math.max(0, this.netRippleTimer - dt * 1.45);
        const env = this.netRippleTimer / 1.25;
        const phase = (1.25 - this.netRippleTimer) * 28.0;
        const ox = this.netRippleOrigin.x;
        const oy = this.netRippleOrigin.y;

        for (let i = 0; i < arr.length; i += 3) {
          const bx = this.netBasePos[i];
          const by = this.netBasePos[i + 1];
          // Pin both left & right ends firmly at the side poles!
          const edgePin = Math.max(0, 1 - Math.pow(Math.abs(bx) / halfW, 4));
          const dist = Math.hypot(bx - ox, by - oy);
          const wave = Math.sin(dist * 6.5 - phase) * Math.exp(-dist * 0.38);
          arr[i + 2] = wave * 0.14 * env * edgePin;
        }
        posAttr.needsUpdate = true;
      } else if (arr[2] !== 0) {
        for (let i = 2; i < arr.length; i += 3) arr[i] = 0;
        posAttr.needsUpdate = true;
      }
    }

    // 2. Drifting Sunlit Dust Motes inside the Afternoon God Rays!
    if (this.dustPoints && this.dustVelocities) {
      const posAttr = this.dustPoints.geometry.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += this.dustVelocities[i] * dt;
        arr[i + 1] += this.dustVelocities[i + 1] * dt + Math.sin(this.elapsed * 1.5 + i) * 0.004;
        arr[i + 2] += this.dustVelocities[i + 2] * dt;
        if (arr[i] > 10) arr[i] = -14;
        if (arr[i + 1] > 11) arr[i + 1] = 0.6;
        if (arr[i + 2] > 16) arr[i + 2] = -15;
        if (arr[i + 2] < -16) arr[i + 2] = 15;
      }
      posAttr.needsUpdate = true;
    }

    // 3. Dynamic Anime Crowd Silhouettes: gentle idle sway -> collective Jump & Arm-Wave Cheer!
    const cheering = this.crowdCheerTimer > 0;
    if (cheering) {
      this.crowdCheerTimer = Math.max(0, this.crowdCheerTimer - dt);
      if (this.crowdCheerTimer <= 0) this.crowdCheerIntensity = 0;
    }
    const cheerBlend = cheering ? Math.min(1, this.crowdCheerTimer / 0.45) : 0;

    for (let i = 0; i < this.crowdMembers.length; i++) {
      const c = this.crowdMembers[i];
      const idleBob = Math.sin(this.elapsed * c.speed + c.phase) * 0.035;
      if (cheerBlend > 0.01) {
        const jump = Math.abs(Math.sin(this.elapsed * 12.5 + c.phase)) * 0.34 * this.crowdCheerIntensity * cheerBlend;
        const armWave = Math.sin(this.elapsed * 16.0 + c.phase) * 0.32 * cheerBlend;
        c.group.position.y = c.baseY + idleBob + jump;
        // Throw BOTH arms straight up cheering!
        c.lArm.rotation.z = THREE.MathUtils.lerp(0.08, -2.75 + armWave, cheerBlend);
        c.rArm.rotation.z = THREE.MathUtils.lerp(-0.08, 2.75 - armWave, cheerBlend);
      } else {
        c.group.position.y = c.baseY + idleBob;
        c.lArm.rotation.z = 0.08 + Math.sin(this.elapsed * c.speed + c.phase) * 0.05;
        c.rArm.rotation.z = -0.08 - Math.sin(this.elapsed * c.speed + c.phase) * 0.05;
      }
    }
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
