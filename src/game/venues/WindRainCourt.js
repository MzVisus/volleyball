import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createAnimePalmTree,
  createBroadleafTree,
  createCrowdController,
  createSharedScoreboardCanvas,
  createSkyShaderDome,
  createWindIndicator,
  getLushLawnTexture,
} from './VenueCommon.js';

/**
 * Venue #4: WindRainCourt (④ 校園風雨球場 — 半室內場・新增)
 * - Iconic Taiwanese school Semi-Indoor covered court (遮雨棚風雨球場)!
 * - High arched curved canopy roof with translucent daylight skylight bands & steel arch ribs
 * - Completely open on all 4 sides supported by tall perimeter steel columns
 * - Keeps floor completely DRY in rain/snow while letting full WIND blow across the court!
 * - Exports overhead canopy floodlight fixture positions for Random Lighting & Glare system!
 */

function createAcrylicCourtTexture(baseHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.05)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 4, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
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
    this.palmCrowns = [];
    this.lightFixturePositions = [];

    this._buildSkyAndLighting();
    this._buildOpenCanopyStructure();
    this._buildCourtFloor();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0xe2e8f0, padColor: 0x0ea5e9, tapeColor: 0xffffff });
    this.windIndicator = createWindIndicator(this.group, 6.2, -3.5);
    this._buildCampusSurroundings();
    this._buildScoreboard();
    this._buildCampusStudents();
  }

  _buildSkyAndLighting() {
    this.scene.background = new THREE.Color(0x60a5fa);
    this.scene.fog = new THREE.Fog(0x93c5fd, 46, 118);

    const skyDome = createSkyShaderDome({
      radius: 105,
      zenithColor: 0x1d4ed8,
      midColor: 0x60a5fa,
      horizonColor: 0xe0f2fe,
      sunColor: 0xfffbeb,
      sunGlowColor: 0xfde68a,
      sunDirection: new THREE.Vector3(-0.48, 0.56, -0.68),
      sunSize: 0.028,
      sunIntensity: 0.9,
      showSun: true,
    });
    this.skyDomeMesh = skyDome.mesh;
    this.skyUniforms = skyDome.uniforms;
    this.skyFlareSprite = skyDome.flareSprite;
    this.group.add(skyDome.mesh);

    const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x334155, 1.08);
    this.group.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7df, 2.0);
    sun.position.set(-14, 17, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 52;
    sun.shadow.camera.left = -15;
    sun.shadow.camera.right = 15;
    sun.shadow.camera.top = 16;
    sun.shadow.camera.bottom = -16;
    sun.shadow.bias = -0.0005;
    this.group.add(sun);

    const fill = new THREE.DirectionalLight(0xbae6fd, 0.62);
    fill.position.set(14, 10, -12);
    this.group.add(fill);
  }

  _buildOpenCanopyStructure() {
    // High Arched Translucent Skylight + Corrugated Steel Roof Canopy (open on all 4 sides!)
    const colMat = createCelMaterial({ color: 0xe2e8f0, bands: 2, shadowTint: 0x475569, rimStrength: 0.3 });
    const steelMat = createCelMaterial({ color: 0x334155, bands: 2, rimStrength: 0.2 });
    const roofMetalMat = createCelMaterial({
      color: 0x1e3a5f,
      bands: 2,
      shadowTint: 0x0f172a,
      side: THREE.DoubleSide,
    });
    const skylightMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
    });

    const colX = 10.2;
    const roofLen = 30.0;
    const eaveY = 9.4;
    const archRise = 2.6;

    // 1. Perimeter Steel Support Columns (completely open sides, NO walls!)
    [-colX, colX].forEach((x) => {
      for (let z = -14; z <= 14.1; z += 7.0) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, eaveY, 10), colMat);
        col.position.set(x, eaveY / 2, z);
        col.castShadow = true;
        addInvertedHullOutline(col, { color: 0x090d16, thickness: 0.02, distanceScale: 0 });
        this.group.add(col);

        // Column base concrete plinth
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, 0.75), steelMat);
        base.position.set(x, 0.225, z);
        this.group.add(base);
      }
      // Side longitudinal gutter beam
      const gutter = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, roofLen), steelMat);
      gutter.position.set(x, eaveY, 0);
      this.group.add(gutter);
    });

    // 2. Curved Arched Steel Roof Canopy Panels + Translucent Center Skylight Band!
    const segs = 12;
    const spanW = colX * 2 + 1.4; // Slight overhang to shed rain cleanly outside court
    for (let i = 0; i < segs; i++) {
      const f0 = i / segs;
      const f1 = (i + 1) / segs;
      const x0 = (f0 - 0.5) * spanW;
      const x1 = (f1 - 0.5) * spanW;
      const y0 = eaveY + Math.sin(f0 * Math.PI) * archRise;
      const y1 = eaveY + Math.sin(f1 * Math.PI) * archRise;
      const mx = (x0 + x1) * 0.5;
      const my = (y0 + y1) * 0.5;
      const segW = Math.hypot(x1 - x0, y1 - y0) + 0.08;
      const ang = Math.atan2(y1 - y0, x1 - x0);

      // Middle 4 segments are translucent daylight skylight panels (採光罩)!
      const isSkylight = i >= 4 && i <= 7;
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(segW, roofLen), isSkylight ? skylightMat : roofMetalMat);
      panel.position.set(mx, my, 0);
      panel.rotation.x = Math.PI / 2;
      panel.rotation.y = -ang;
      this.group.add(panel);
    }

    // 3. Curved Steel Arch Trusses & Hanging Canopy Floodlights (for Random Lighting & Glare!)
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let z = -14; z <= 14.1; z += 7.0) {
      for (let i = 0; i < segs; i++) {
        const f0 = i / segs;
        const f1 = (i + 1) / segs;
        const x0 = (f0 - 0.5) * (colX * 2);
        const x1 = (f1 - 0.5) * (colX * 2);
        const y0 = eaveY + Math.sin(f0 * Math.PI) * archRise - 0.25;
        const y1 = eaveY + Math.sin(f1 * Math.PI) * archRise - 0.25;
        const rib = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0), 0.22, 0.22), steelMat);
        rib.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, z);
        rib.rotation.z = Math.atan2(y1 - y0, x1 - x0);
        this.group.add(rib);
      }
      if (Math.abs(z) <= 8) {
        [-4.5, 4.5].forEach((lx) => {
          const ly = eaveY + 1.55;
          this.lightFixturePositions.push(new THREE.Vector3(lx, ly, z));
          const housing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 0.55), steelMat);
          housing.position.set(lx, ly + 0.14, z);
          const lens = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.42), lampMat);
          lens.rotation.x = Math.PI / 2;
          lens.position.set(lx, ly, z);
          this.group.add(housing, lens);
        });
      }
    }
  }

  _buildCourtFloor() {
    // Wide outer sunlit green campus lawn beyond the acrylic pad
    const grassMat = new THREE.MeshLambertMaterial({ map: getLushLawnTexture(22, 22) });
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), grassMat);
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -0.04;
    this.group.add(grass);

    // Clean dry acrylic Teal-Blue Apron + Vivid Forest-Green Inner Court (classic Taiwanese 風雨球場!)
    const outerMat = createCelMaterial({
      map: createAcrylicCourtTexture('#2d7da1'),
      bands: 2,
      shadowTint: 0x16425b,
      specStrength: 0.14,
    });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(22.5, 0.06, 31.5), outerMat);
    pad.position.y = -0.03;
    pad.receiveShadow = true;
    this.group.add(pad);

    const innerMat = createCelMaterial({
      map: createAcrylicCourtTexture('#3b8c52'),
      bands: 3,
      shadowTint: 0x1e4d2e,
      highlightBoost: 1.12,
      specStrength: 0.16,
    });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(COURT.WIDTH + 0.14, 0.04, COURT.LENGTH + 0.14), innerMat);
    slab.position.y = -0.015;
    slab.receiveShadow = true;
    addInvertedHullOutline(slab, { color: 0x090d16, thickness: 0.025, distanceScale: 0.001 });
    this.group.add(slab);

    addStandardCourtLines(this.group, 0xffffff, 0.075, 0.008);
  }

  _buildCampusSurroundings() {
    // Open campus buildings, trees & palms clearly visible around all 4 sides!
    const bldgMat = createCelMaterial({ color: 0xe7dfd1, bands: 2, shadowTint: 0x64748b });
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(10, 14, 26), bldgMat);
    bldg.position.set(25, 7, -6);
    this.group.add(bldg);

    [
      [-17, -14, 1.08],
      [-18, -3, 1.18],
      [-17, 9, 1.12],
      [-9, -22, 1.15],
      [2, -23, 1.08],
      [14, -21, 1.22],
      [17, 13, 1.0],
    ].forEach(([tx, tz, sc]) => {
      const t = createBroadleafTree(sc, { isNight: false });
      t.position.set(tx, 0, tz);
      t.rotation.y = Math.random() * Math.PI * 2;
      this.group.add(t);
    });

    [
      [15.2, -12, 10.5],
      [15.8, 5, 9.6],
      [-15.5, 16, 10.2],
    ].forEach(([px, pz, ph]) => {
      const { tree, crown } = createAnimePalmTree(ph, 0x6b4f3a, 0x1e6b35);
      tree.position.set(px, 0, pz);
      this.group.add(tree);
      this.palmCrowns.push({ crown, phase: Math.random() * Math.PI * 2 });
    });
  }

  _buildScoreboard() {
    this.sb = createSharedScoreboardCanvas();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 1.6, 0.22),
      createCelMaterial({ color: 0x0f172a, bands: 2 })
    );
    frame.position.set(0, 7.8, -14.2);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.36), new THREE.MeshBasicMaterial({ map: this.sb.tex }));
    screen.position.set(0, 7.8, -14.05);
    this.group.add(frame, screen);
    this.updateScoreboard3D(0, 0, 'WIND-RAIN COURT', 0, 0);
  }

  _buildCampusStudents() {
    // Organic campus students gathered closely along the sheltered court curb (Row 1 seated dense -> Row 2-3 standing behind!)
    this.crowd = createCrowdController(this.group, [0x0ea5e9, 0xf97316, 0xfacc15, 0x334155, 0x10b981, 0xf8fafc], 0xffe4a8);
    [-1, 1].forEach((side) => {
      this.crowd.spawnOrganicGallery({
        axis: 'z',
        range: [-9.5, 9.5],
        frontCoord: side * 8.0,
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

    const windBoost = env ? 1 + env.windSpeed * 0.25 : 1;
    this.palmCrowns.forEach((p) => {
      p.crown.rotation.z = Math.sin(this.elapsed * 1.5 * windBoost + p.phase) * 0.06 * windBoost;
    });
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
