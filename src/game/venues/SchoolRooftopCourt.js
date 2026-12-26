import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createChainLinkTexture,
  createCrowdController,
  createSharedScoreboardCanvas,
  createSkyShaderDome,
  createWindIndicator,
} from './VenueCommon.js';

/**
 * Venue #4: SchoolRooftopCourt (黃昏高校天台球場 — 青春動漫經典場景!)
 * - Painted terracotta-red inner court on weathered concrete rooftop deck with crisp white chalk lines
 * - High rooftop wire safety fence all around + iconic concrete stairwell block, water tower & glowing vending machine
 * - Stylized cel-shaded anime twilight city skyline with glowing tower windows below the rooftop edge
 * - Drifting pink cherry-blossom petals (飄落櫻花瓣) + cheering schoolmates along the fence!
 */

function createConcreteTexture(baseHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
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
  tex.repeat.set(5, 9);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural Dual-Map Urban Skyscraper Facade Generator (Albedo + Glowing Window EmissiveMap, 256x512):
 * Modeled after Manhattan / Lincoln Center twilight blue-hour architecture:
 *   - 'glass_dark' : Dark blue-steel curtain-wall skyscraper with sleek spandrels & warm amber office bands
 *   - 'limestone'  : Crisp ivory-white stone residential tower with neat window grids & glowing warm lobby
 *   - 'brick'      : Classic warm brown-brick high-rise with golden residential window lights
 *   - 'teal_condo' : Reflective cyan-teal modern glass tower with horizontal balcony slabs & cozy lights
 */
function createSkyscraperFacadeMaps(style = 'glass_dark', seed = 1) {
  const w = 256;
  const h = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const cCtx = colCanvas.getContext('2d');

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const eCtx = emCanvas.getContext('2d');
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  // Deterministic pseudo-random per building style so facades stay crisp & varied
  let s = seed * 16807 % 2147483647;
  const rnd = () => {
    s = (s * 48271) % 2147483647;
    return (s & 0xffff) / 0xffff;
  };

  const palettes = {
    glass_dark: {
      wall: '#1a2c42',
      spandrel: '#2b4059',
      glassOff: ['#1e3a57', '#264a6b', '#172d44', '#2e587d'],
      litCols: ['#ffcf75', '#ffab4c', '#ffe8b0', '#ffd584'],
      cols: 12,
      rows: 34,
      litProb: 0.34,
      bandMode: true,
    },
    limestone: {
      wall: '#d9d5cc',
      spandrel: '#c7c1b6',
      glassOff: ['#354a60', '#425b75', '#2c3d4f', '#516f8c'],
      litCols: ['#ffe4a3', '#ffc870', '#fff2cc'],
      cols: 10,
      rows: 28,
      litProb: 0.30,
      bandMode: false,
    },
    brick: {
      wall: '#5c3c34',
      spandrel: '#472d27',
      glassOff: ['#233245', '#2c3f57', '#1d2838'],
      litCols: ['#ffb957', '#ff9838', '#ffe199', '#ffc76b'],
      cols: 10,
      rows: 26,
      litProb: 0.38,
      bandMode: false,
    },
    teal_condo: {
      wall: '#4e6f7d',
      spandrel: '#96aeb8',
      glassOff: ['#2d5b70', '#3d728a', '#23495c', '#4f8aa3'],
      litCols: ['#ffd98c', '#ffb65c', '#fff0c2'],
      cols: 11,
      rows: 30,
      litProb: 0.36,
      bandMode: true,
    },
  };

  const cfg = palettes[style] || palettes.glass_dark;
  cCtx.fillStyle = cfg.wall;
  cCtx.fillRect(0, 0, w, h);

  // Subtle architectural stone / brick / glass wall shading
  for (let i = 0; i < 120; i++) {
    cCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(10,16,28,0.05)';
    cCtx.fillRect(rnd() * w, rnd() * h, 10 + rnd() * 24, 4 + rnd() * 14);
  }

  const padX = 8;
  const padY = 10;
  const cellW = (w - padX * 2) / cfg.cols;
  const cellH = (h - padY * 2) / cfg.rows;

  for (let r = 0; r < cfg.rows; r++) {
    const fy = padY + r * cellH;
    // Horizontal floor slab / balcony ledge
    cCtx.fillStyle = cfg.spandrel;
    cCtx.fillRect(0, fy + cellH - 2.6, w, 2.6);

    const floorLitBias = cfg.bandMode && rnd() < 0.24 ? 0.55 : 0.0;
    const isLobbyFloor = r >= cfg.rows - 2;

    for (let c = 0; c < cfg.cols; c++) {
      const fx = padX + c * cellW;
      const winW = cellW * (cfg.bandMode ? 0.80 : 0.62);
      const winH = cellH * (isLobbyFloor ? 0.78 : 0.62);
      const wx = fx + (cellW - winW) * 0.5;
      const wy = fy + (cellH - winH) * 0.45;

      const lit = isLobbyFloor ? rnd() < 0.88 : rnd() < cfg.litProb + floorLitBias;
      if (lit) {
        const lCol = cfg.litCols[Math.floor(rnd() * cfg.litCols.length)];
        cCtx.fillStyle = lCol;
        cCtx.fillRect(wx, wy, winW, winH);
        eCtx.fillStyle = lCol;
        eCtx.fillRect(wx, wy, winW, winH);
        // Subtle window mullion bar
        cCtx.fillStyle = 'rgba(20, 28, 42, 0.28)';
        cCtx.fillRect(wx + winW * 0.48, wy, 1.2, winH);
      } else {
        const gCol = cfg.glassOff[Math.floor(rnd() * cfg.glassOff.length)];
        cCtx.fillStyle = gCol;
        cCtx.fillRect(wx, wy, winW, winH);
        // Subtle sky reflection highlight on upper panes
        if (r < cfg.rows * 0.45) {
          cCtx.fillStyle = 'rgba(180, 215, 255, 0.14)';
          cCtx.fillRect(wx, wy, winW, winH * 0.42);
        }
      }
    }
  }

  // Crisp top roof cornice trim
  cCtx.fillStyle = cfg.spandrel;
  cCtx.fillRect(0, 0, w, 7);

  const map = new THREE.CanvasTexture(colCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  return { map, emissiveMap };
}

/**
 * Generates soft luminous blue-hour twilight clouds drifting across the urban sky
 */
function createTwilightCloudTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 128);
  const puffs = [
    [68, 76, 52],
    [118, 60, 62],
    [168, 70, 52],
    [206, 82, 38],
    [42, 86, 36],
  ];
  puffs.forEach(([x, y, r]) => {
    const g = ctx.createRadialGradient(x, y - r * 0.12, 4, x, y, r);
    g.addColorStop(0.0, 'rgba(255, 250, 240, 0.82)');
    g.addColorStop(0.55, 'rgba(218, 232, 250, 0.46)');
    g.addColorStop(1.0, 'rgba(186, 212, 245, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SchoolRooftopCourt {
  constructor(scene) {
    this.id = 'sky_rooftop';
    this.displayName = '黃昏高校天台球場';
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.elapsed = 0;

    this._buildTwilightSky();
    this._buildRooftopDeck();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0x334155, padColor: 0xf43f5e, tapeColor: 0xffffff });
    this.windIndicator = createWindIndicator(this.group, 6.2, -3.5);
    this._buildRooftopFenceAndStructures();
    this._buildCitySkyline();
    this._buildScoreboard();
    this._buildSchoolmates();
  }

  _buildTwilightSky() {
    // Blue-hour Manhattan twilight sky (luminous cobalt upper sky -> creamy golden-peach western horizon!)
    this.scene.background = new THREE.Color(0x3a6eb5);
    this.scene.fog = new THREE.Fog(0x6388ba, 62, 162);

    const skyDome = createSkyShaderDome({
      radius: 155,
      zenithColor: 0x24569e,
      midColor: 0x6ba0db,
      horizonColor: 0xfef0c7,
      sunColor: 0xfff8dc,
      sunGlowColor: 0xfdba74,
      sunDirection: new THREE.Vector3(-0.66, 0.14, -0.74),
      sunSize: 0.026,
      sunGlowPower: 6.5,
      sunIntensity: 0.84,
      showSun: true,
    });
    this.skyDomeMesh = skyDome.mesh;
    this.skyUniforms = skyDome.uniforms;
    this.skyFlareSprite = skyDome.flareSprite;
    this.group.add(skyDome.mesh);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x3b3348, 0.96);
    this.group.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe0b2, 1.95);
    sun.position.set(-18, 13, -14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 52;
    sun.shadow.camera.left = -15;
    sun.shadow.camera.right = 15;
    sun.shadow.camera.top = 15;
    sun.shadow.camera.bottom = -15;
    sun.shadow.bias = -0.0005;
    this.group.add(sun);

    // Soft glowing blue-hour twilight clouds drifting gently behind the Manhattan skyline
    const cloudTex = createTwilightCloudTexture();
    this.skyClouds = [];
    [
      { ang: -1.82, dist: 118, y: 38, sx: 64, sy: 22 },
      { ang: -1.32, dist: 114, y: 42, sx: 70, sy: 24 },
      { ang: -0.78, dist: 120, y: 36, sx: 58, sy: 20 },
      { ang: 0.45, dist: 116, y: 40, sx: 62, sy: 22 },
      { ang: 2.15, dist: 118, y: 39, sx: 60, sy: 21 },
    ].forEach((sp, i) => {
      const mat = new THREE.SpriteMaterial({
        map: cloudTex,
        transparent: true,
        opacity: 0.72,
        alphaTest: 0.01,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(Math.cos(sp.ang) * sp.dist, sp.y, Math.sin(sp.ang) * sp.dist);
      sprite.scale.set(sp.sx, sp.sy, 1);
      this.group.add(sprite);
      this.skyClouds.push({ sprite, ang: sp.ang, dist: sp.dist, baseY: sp.y, speed: 0.0055 + i * 0.001 });
    });
  }

  _buildRooftopDeck() {
    // Concrete rooftop apron
    const deckMat = createCelMaterial({
      map: createConcreteTexture('#64748b'),
      bands: 2,
      shadowTint: 0x2e294e,
      rimStrength: 0.0,
    });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(26, 2.2, 34), deckMat);
    deck.position.y = -1.12;
    deck.receiveShadow = true;
    addInvertedHullOutline(deck, { color: 0x090d16, thickness: 0.04, distanceScale: 0 });
    this.group.add(deck);

    // Painted Terracotta-Coral Athletic Court Surface
    const courtMat = createCelMaterial({
      map: createConcreteTexture('#dc583a'),
      bands: 3,
      shadowTint: 0x4c1d4b,
      highlightBoost: 1.12,
      specStrength: 0.1,
    });
    const court = new THREE.Mesh(new THREE.BoxGeometry(COURT.WIDTH + 0.14, 0.036, COURT.LENGTH + 0.14), courtMat);
    court.position.y = -0.018;
    court.receiveShadow = true;
    addInvertedHullOutline(court, { color: 0x090d16, thickness: 0.025, distanceScale: 0.001 });
    this.group.add(court);

    addStandardCourtLines(this.group, 0xffffff, 0.075, 0.006);
  }

  _buildRooftopFenceAndStructures() {
    const parapetMat = createCelMaterial({ color: 0x94a3b8, bands: 2 });
    const postMat = createCelMaterial({ color: 0x334155, bands: 2 });
    const fenceMat = new THREE.MeshBasicMaterial({
      map: createChainLinkTexture(22, 4),
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const fx = 12.6;
    const fz = 16.6;
    const fenceH = 4.6;

    // Concrete knee parapet wall + tall chain-link safety fence around rooftop!
    [-fx, fx].forEach((x) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.9, fz * 2), parapetMat);
      wall.position.set(x, 0.45, 0);
      addInvertedHullOutline(wall, { color: 0x090d16, thickness: 0.02, distanceScale: 0 });
      this.group.add(wall);

      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(fz * 2, fenceH), fenceMat);
      mesh.position.set(x, 0.9 + fenceH / 2, 0);
      mesh.rotation.y = Math.PI / 2;
      this.group.add(mesh);

      for (let z = -fz; z <= fz + 0.1; z += 4.15) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, fenceH + 0.2, 6), postMat);
        post.position.set(x, 0.9 + fenceH / 2, z);
        this.group.add(post);
      }
    });

    [-fz, fz].forEach((z) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(fx * 2, 0.9, 0.42), parapetMat);
      wall.position.set(0, 0.45, z);
      addInvertedHullOutline(wall, { color: 0x090d16, thickness: 0.02, distanceScale: 0 });
      this.group.add(wall);

      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(fx * 2, fenceH), fenceMat);
      mesh.position.set(0, 0.9 + fenceH / 2, z);
      this.group.add(mesh);
    });

    // Iconic Japanese High-School Rooftop Stairwell Penthouse & Elevated Water Tank!
    const stairHouse = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 3.6, 5.8),
      createCelMaterial({ color: 0xe2e8f0, bands: 2, shadowTint: 0x475569 })
    );
    stairHouse.position.set(-9.4, 1.8, -12.6);
    addInvertedHullOutline(stairHouse, { color: 0x090d16, thickness: 0.03, distanceScale: 0 });
    this.group.add(stairHouse);

    // Metal door on stairwell
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 2.2, 1.3),
      createCelMaterial({ color: 0x0284c7, bands: 2 })
    );
    door.position.set(-6.78, 1.1, -12.2);
    this.group.add(door);

    // Rooftop Water Tank!
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 2.2, 14),
      createCelMaterial({ color: 0xcbd5e1, bands: 2, rimStrength: 0.35 })
    );
    tank.position.set(-9.4, 4.9, -12.6);
    addInvertedHullOutline(tank, { color: 0x090d16, thickness: 0.028, distanceScale: 0 });
    this.group.add(tank);

    // Glowing Drink Vending Machine by the Right Fence!
    const vend = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 1.95, 1.25),
      createCelMaterial({ color: 0xf8fafc, bands: 2 })
    );
    vend.position.set(11.4, 0.98, 6.2);
    addInvertedHullOutline(vend, { color: 0x090d16, thickness: 0.02, distanceScale: 0 });
    const vendGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.1), new THREE.MeshBasicMaterial({ color: 0xbae6fd }));
    vendGlow.position.set(10.95, 1.15, 6.2);
    vendGlow.rotation.y = -Math.PI / 2;
    this.group.add(vend, vendGlow);
  }

  _buildCitySkyline() {
    // === Photo-Faithful Manhattan / Lincoln Center Blue-Hour Metropolitan Skyline ===
    // 1. Pre-build 4 rich architectural facade materials (Albedo + Glowing Window EmissiveMap!)
    const styles = ['glass_dark', 'limestone', 'brick', 'teal_condo'];
    const styleMats = {};
    styles.forEach((st, idx) => {
      const { map, emissiveMap } = createSkyscraperFacadeMaps(st, 17 + idx * 31);
      styleMats[st] = new THREE.MeshStandardMaterial({
        map,
        emissiveMap,
        emissive: new THREE.Color(0xffdfa3),
        emissiveIntensity: 1.05,
        roughness: st === 'glass_dark' || st === 'teal_condo' ? 0.32 : 0.78,
        metalness: st === 'glass_dark' ? 0.35 : st === 'teal_condo' ? 0.25 : 0.05,
      });
    });

    const roofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, metalness: 0.1 });
    const lightRoofMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.82, metalness: 0.08 });
    const redBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    const spireMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4, metalness: 0.6 });

    // Ground-level urban city floor & illuminated avenue below the rooftop (-18m)
    const cityGround = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ color: 0x1e2636, roughness: 0.92 })
    );
    cityGround.rotation.x = -Math.PI / 2;
    cityGround.position.y = -18.0;
    this.group.add(cityGround);

    // Helper: Builds a multi-tier stepped Manhattan skyscraper with podium, shaft, setback crown & rooftop penthouse!
    const buildSteppedTower = (x, z, w, d, h, style, rotY = 0, addSpire = false) => {
      const tower = new THREE.Group();
      tower.position.set(x, -18.0, z);
      tower.rotation.y = rotY;
      const mat = styleMats[style] || styleMats.glass_dark;
      const capMat = style === 'limestone' ? lightRoofMat : roofMat;

      // Main architectural shaft
      const shaftH = h * 0.78;
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(w, shaftH, d), mat);
      shaft.position.y = shaftH * 0.5;
      tower.add(shaft);

      // Stepped setback upper tier (gives iconic NYC tiered high-rise silhouette!)
      const upperW = w * 0.78;
      const upperD = d * 0.80;
      const upperH = h * 0.22;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(upperW, upperH, upperD), mat);
      upper.position.y = shaftH + upperH * 0.5;
      tower.add(upper);

      // Clean parapet roof cap + mechanical penthouse bulkhead
      const cap = new THREE.Mesh(new THREE.BoxGeometry(upperW + 0.35, 0.55, upperD + 0.35), capMat);
      cap.position.y = h + 0.25;
      tower.add(cap);

      const mech = new THREE.Mesh(new THREE.BoxGeometry(upperW * 0.52, 2.2, upperD * 0.48), capMat);
      mech.position.set(0, h + 1.45, 0);
      tower.add(mech);

      // Tall skyscraper communications spire & glowing red aviation warning beacons
      if (addSpire || h >= 44) {
        const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.16, 6.5, 6), spireMat);
        antenna.position.set(0, h + 5.6, 0);
        tower.add(antenna);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 6), redBeaconMat);
        beacon.position.set(0, h + 8.9, 0);
        tower.add(beacon);
      }

      this.group.add(tower);
    };

    // 2. Centerpiece Illuminated Classical Colonnade Cultural Hall & Glowing Plaza directly ahead (-Z, echoing Lincoln Center!)
    const buildCulturalHallPlaza = () => {
      const hallGroup = new THREE.Group();
      hallGroup.position.set(-4, -18.0, -34);

      const travertineMat = new THREE.MeshStandardMaterial({ color: 0xddd4c2, roughness: 0.75 });
      const warmLobbyMat = new THREE.MeshBasicMaterial({ color: 0xffb84d });
      const bannerRedMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.7 });
      const bannerCreamMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 });

      // Glowing warm amber interior glass core
      const core = new THREE.Mesh(new THREE.BoxGeometry(24, 11.2, 14), warmLobbyMat);
      core.position.set(0, 5.6, 0);
      hallGroup.add(core);

      // Classic travertine cornice roof & upper mechanical penthouse box
      const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(25.8, 1.35, 15.8), travertineMat);
      roofSlab.position.set(0, 11.4, 0);
      hallGroup.add(roofSlab);

      const upperBox = new THREE.Mesh(new THREE.BoxGeometry(16.5, 3.2, 10.5), travertineMat);
      upperBox.position.set(0, 13.6, -0.5);
      hallGroup.add(upperBox);

      // Tall slender classical travertine colonnade pillars across front & sides framing the warm golden lobby!
      for (let px = -12.2; px <= 12.21; px += 2.44) {
        const colF = new THREE.Mesh(new THREE.BoxGeometry(0.68, 11.0, 0.75), travertineMat);
        colF.position.set(px, 5.5, 7.45);
        hallGroup.add(colF);
      }
      for (let pz = -6.8; pz <= 6.81; pz += 2.72) {
        [-12.45, 12.45].forEach((sideX) => {
          const colS = new THREE.Mesh(new THREE.BoxGeometry(0.75, 11.0, 0.68), travertineMat);
          colS.position.set(sideX, 5.5, pz);
          hallGroup.add(colS);
        });
      }

      // Decorative vertical concert banners hung between front colonnade pillars!
      [-2.4, 2.4].forEach((bx, idx) => {
        const b = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 5.8), idx === 0 ? bannerCreamMat : bannerRedMat);
        b.position.set(bx, 6.4, 7.86);
        hallGroup.add(b);
      });

      // Glowing fountain centerpiece & geometric plaza apron on the left foreground (-X)
      const plazaSlab = new THREE.Mesh(
        new THREE.BoxGeometry(26, 0.4, 18),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 })
      );
      plazaSlab.position.set(-16, 0.2, 9);
      hallGroup.add(plazaSlab);

      const fountainGlow = new THREE.Mesh(
        new THREE.CylinderGeometry(2.4, 2.8, 1.4, 14),
        new THREE.MeshBasicMaterial({ color: 0xffe49e })
      );
      fountainGlow.position.set(-16, 1.0, 9);
      hallGroup.add(fountainGlow);

      // Glowing avenue street lights & tiny car headlights/taillights running past the right side (+X)
      const avenue = new THREE.Mesh(
        new THREE.PlaneGeometry(11, 78),
        new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.75 })
      );
      avenue.rotation.x = -Math.PI / 2;
      avenue.position.set(19, 0.08, 0);
      hallGroup.add(avenue);

      const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
      const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      for (let tz = -30; tz <= 30; tz += 5.5) {
        const carL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.55), headMat);
        carL.position.set(16.8 + (tz % 2) * 0.6, 0.4, tz);
        const carR = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.55), tailMat);
        carR.position.set(21.2 - (tz % 2) * 0.5, 0.4, tz + 2.2);
        hallGroup.add(carL, carR);
      }

      this.group.add(hallGroup);
    };
    buildCulturalHallPlaza();

    // 3. Hand-Composed Hero Manhattan Skyline Directly Framing the North (-Z) Vista (matching the uploaded photo!)
    //    Left tall dark glass spire + white limestone tower in front, center warm brick & teal glass high-rises,
    //    right soaring stacked limestone + dark penthouse skyscraper!
    const heroNorthTowers = [
      // Iconic Left Pair: Tall dark glass skyscraper behind crisp ivory-white limestone high-rise!
      [-23, -54, 11.5, 10.5, 56, 'glass_dark', 0.08, true],
      [-21, -44, 9.8, 9.2, 34, 'limestone', 0.05, false],
      // Center-Mid Warm Brick & Shimmering Teal-Glass Condo Pair!
      [2, -56, 9.5, 8.8, 42, 'brick', -0.06, false],
      [14, -54, 10.2, 9.4, 40, 'teal_condo', 0.04, false],
      // Right Hero Cluster: Limestone high-rise with soaring dark glass upper tower rising behind it!
      [34, -46, 11.2, 10.4, 44, 'limestone', -0.10, false],
      [37, -54, 9.2, 8.8, 60, 'glass_dark', -0.08, true],
      // Far-left & Mid-back skyline depth fillers
      [-42, -52, 9.6, 9.0, 32, 'limestone', 0.14, false],
      [-34, -64, 11.0, 9.8, 41, 'teal_condo', 0.06, false],
      [-9, -68, 10.8, 10.0, 36, 'glass_dark', -0.04, false],
      [24, -66, 9.6, 9.2, 38, 'brick', 0.08, false],
      [48, -42, 10.4, 9.6, 36, 'brick', -0.14, false],
    ];
    heroNorthTowers.forEach(([x, z, w, d, h, st, ry, sp]) => buildSteppedTower(x, z, w, d, h, st, ry, sp));

    // 4. Full 360° Surrounding Metropolitan High-Rise Ring (East, South, West & Outer Deep Skyline!)
    const ringCount = 34;
    for (let i = 0; i < ringCount; i++) {
      const ang = (i / ringCount) * Math.PI * 2;
      // Keep north hero corridor (-2.35 .. -0.80 rad) clear in the inner ring so our hand-composed photo vista shines!
      const isNorthHero = ang > Math.PI * 1.18 && ang < Math.PI * 1.82;
      const dist = isNorthHero ? 76 + (i % 3) * 11 : 42 + (i % 4) * 11;
      const bx = Math.cos(ang) * dist;
      const bz = Math.sin(ang) * dist;
      const bw = 7.5 + (i % 4) * 2.1;
      const bd = 7.0 + ((i + 2) % 3) * 2.4;
      const bh = isNorthHero ? 28 + ((i * 11) % 24) : 22 + ((i * 9) % 34);
      const st = styles[i % styles.length];
      buildSteppedTower(bx, bz, bw, bd, bh, st, -ang + (i % 2) * 0.15, i % 7 === 0);
    }
  }

  _buildScoreboard() {
    this.sb = createSharedScoreboardCanvas();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 1.75, 0.24),
      createCelMaterial({ color: 0x0f172a, bands: 2 })
    );
    frame.position.set(0, 3.6, -16.2);
    addInvertedHullOutline(frame, { color: 0x090d16, thickness: 0.025, distanceScale: 0 });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 1.5), new THREE.MeshBasicMaterial({ map: this.sb.tex }));
    screen.position.set(0, 3.6, -16.05);
    this.group.add(frame, screen);

    this.updateScoreboard3D(0, 0, 'ROOFTOP 3v3', 0, 0);
  }

  _buildSchoolmates() {
    this.crowd = createCrowdController(this.group, [0x0f172a, 0x1e293b, 0x312e81, 0xf8fafc, 0xf43f5e], 0xfbcfe8);
    // Right sideline along rooftop fence: 3 organic rows (Row 1 seated closest & densest -> Row 2-3 standing behind!)
    this.crowd.spawnOrganicGallery({
      axis: 'z',
      range: [-10.0, 4.2], // Clear of vending machine at z=6.2
      frontCoord: 8.2,
      outwardSign: 1,
      faceYaw: -Math.PI / 2,
      baseY: 0,
      rows: 3,
      rowSpacing: 0.98,
      rowDensities: [0.84, 0.58, 0.32],
      rowBaseSteps: [0.95, 1.15, 1.48],
      stickProb: 0.18,
      rowPostures: ['seated', 'standing', 'standing'],
    });
    // Left sideline (clear of stairwell penthouse at z=-12.6): 2 organic rows (Row 1 seated -> Row 2 standing)
    this.crowd.spawnOrganicGallery({
      axis: 'z',
      range: [-5.5, 10.5],
      frontCoord: -8.2,
      outwardSign: -1,
      faceYaw: Math.PI / 2,
      baseY: 0,
      rows: 2,
      rowSpacing: 1.0,
      rowDensities: [0.76, 0.46],
      rowBaseSteps: [1.02, 1.3],
      stickProb: 0.16,
      rowPostures: ['seated', 'standing'],
    });
    // Far baseline along north fence: 2 organic rows (Row 1 seated -> Row 2 standing)
    this.crowd.spawnOrganicGallery({
      axis: 'x',
      range: [-4.8, 8.8],
      frontCoord: -13.0,
      outwardSign: -1,
      faceYaw: 0,
      baseY: 0,
      rows: 2,
      rowSpacing: 1.02,
      rowDensities: [0.74, 0.44],
      rowBaseSteps: [1.04, 1.32],
      stickProb: 0.2,
      rowPostures: ['seated', 'standing'],
    });
  }

  updateScoreboard3D(pScore, oScore, label = 'ROOFTOP 3v3', pSets = 0, oSets = 0) {
    this.sb.draw(pScore, oScore, label, pSets, oSets, '#ec4899');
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

    if (this.skyClouds?.length) {
      const cloudBoost = env ? 1 + env.windSpeed * 0.18 : 1;
      for (const c of this.skyClouds) {
        c.ang += dt * c.speed * cloudBoost;
        c.sprite.position.set(
          Math.cos(c.ang) * c.dist,
          c.baseY + Math.sin(this.elapsed * 0.25 + c.ang) * 0.6,
          Math.sin(c.ang) * c.dist
        );
      }
    }
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
