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
 * Venue #13 (Outdoor): UnderBridgeCourt (河濱高架橋下排球場 — 依實景高架橋照片打造)
 * - Overhead concrete expressway viaduct (clear height 11.4m — safely above max jump spikes!)
 *   with 7 parallel precast concrete I-beams, massive twin-column tapered bridge piers & civic art murals!
 * - Authentic Taiwanese riverfront park color-blocked court surface:
 *   Sky-blue playing court (#2b7cb3) + sage-green inner apron (#4d7863) + terracotta-red outer jogging ring (#8c423c)!
 * - Left side (-X): Chain-link fence, riverside guardrail & smoothly flowing river (pure Shader Gradient, ZERO particles!)
 * - Right side (+X): Chain-link fence, colorful street-art graffiti retaining wall, benches & cheering streetball crowd!
 * - Supports bridge rain/snow shelter (rain & snow fall outside the viaduct deck while wind blows underneath!)
 *   and under-bridge industrial orange/white night floodlights on 🌙 月亮 mode!
 */

function createWeatheredConcreteTexture(baseHex = '#94989d', addSeams = true) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 1600; i++) {
    const shade = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(22,26,32,0.075)';
    ctx.fillStyle = shade;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 4 + Math.random() * 14, 3 + Math.random() * 10);
  }
  // Subtle rain streaks & concrete formwork joints
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = 'rgba(28, 34, 40, 0.06)';
    ctx.fillRect(Math.random() * 512, Math.random() * 256, 2 + Math.random() * 5, 60 + Math.random() * 180);
  }
  if (addSeams) {
    ctx.strokeStyle = 'rgba(30, 36, 44, 0.16)';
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

function createAcrylicSportTexture(baseHex, repeatX = 4, repeatY = 7) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 720; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(12,18,28,0.05)';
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

/**
 * Vibrant Street-Art Graffiti Retaining Wall Texture (1024x256)
 */
function createGraffitiWallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Weathered concrete retaining wall base
  ctx.fillStyle = '#737982';
  ctx.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.08)';
    ctx.fillRect(Math.random() * 1024, Math.random() * 256, 8 + Math.random() * 22, 4 + Math.random() * 10);
  }

  // Bold colorful street-art spray-paint splashes & geometric tags!
  const sprayCols = ['#f97316', '#06b6d4', '#facc15', '#ec4899', '#22c55e', '#a855f7', '#ef4444'];
  for (let i = 0; i < 28; i++) {
    const cx = 40 + Math.random() * 944;
    const cy = 50 + Math.random() * 150;
    const r = 24 + Math.random() * 46;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    grad.addColorStop(0, sprayCols[i % sprayCols.length]);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;

  // Stylized bold street-volleyball typography murals
  const murals = [
    { text: 'STREET ACE', x: 170, y: 155, fill: '#facc15', stroke: '#0f172a' },
    { text: 'FLY HIGH', x: 515, y: 145, fill: '#38bdf8', stroke: '#1e1b4b' },
    { text: 'RIVER SPIKE', x: 845, y: 158, fill: '#fb7185', stroke: '#18181b' },
  ];
  ctx.textAlign = 'center';
  ctx.font = '900 italic 54px "Segoe UI", Impact, sans-serif';
  murals.forEach((m) => {
    ctx.lineWidth = 10;
    ctx.strokeStyle = m.stroke;
    ctx.strokeText(m.text, m.x, m.y);
    ctx.fillStyle = m.fill;
    ctx.fillText(m.text, m.x, m.y);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Civic Riverfront Mural Signboard mounted on concrete viaduct pier columns (just like Photo #2!)
 */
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

  // Stylized riverfront park silhouette & volleyball icon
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
  ctx.fillText(variant === 0 ? 'RIVER PARK' : 'UNDER BRIDGE', 102, 58);
  ctx.font = '700 15px "Segoe UI", sans-serif';
  ctx.fillText('STREET VOLLEYBALL', 102, 84);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class UnderBridgeCourt {
  constructor(scene) {
    this.id = 'under_bridge';
    this.displayName = '河濱高架橋下排球場';
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.elapsed = 0;
    this.riverPhase = 0;
    this.riverUniforms = null;
    this.floodlightCones = [];
    this.floodlightLamps = [];
    this.lightFixturePositions = [];

    this._buildSkyAndLighting();
    this._buildRiverfrontParkFloor();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0x0284c7, padColor: 0xf97316, tapeColor: 0xffffff });
    this.windIndicator = createWindIndicator(this.group, 6.2, -3.5);
    this._buildConcreteViaduct();
    this._buildFlowingRiverAndEmbankment();
    this._buildStreetFencesGraffitiAndProps();
    this._buildScoreboard();
    this._buildStreetCrowd();
  }

  _buildSkyAndLighting() {
    this.scene.background = new THREE.Color(0x60a5fa);
    this.scene.fog = new THREE.Fog(0xd4e7f7, 52, 165);

    const skyDome = createSkyShaderDome({
      radius: 155,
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

    const hemi = new THREE.HemisphereLight(0xeef6ff, 0x3b444f, 0.92);
    this.group.add(hemi);

    // Oblique sunlight slanting in from beside the bridge — casting crisp dramatic bridge shadow vs sunlit strips!
    const sun = new THREE.DirectionalLight(0xfff5db, 2.25);
    sun.position.set(-24, 15, -14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 68;
    sun.shadow.camera.left = -22;
    sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 24;
    sun.shadow.camera.bottom = -24;
    sun.shadow.bias = -0.0005;
    this.group.add(sun);
  }

  _buildRiverfrontParkFloor() {
    const concreteTex = createWeatheredConcreteTexture('#8d939b', true);
    concreteTex.repeat.set(18, 22);

    // Outer riverfront park concrete ground
    const groundMat = new THREE.MeshStandardMaterial({
      map: concreteTex,
      roughness: 0.88,
      metalness: 0.02,
    });
    const parkGround = new THREE.Mesh(new THREE.PlaneGeometry(160, 175), groundMat);
    parkGround.rotation.x = -Math.PI / 2;
    parkGround.position.set(14, -0.04, 0);
    parkGround.receiveShadow = true;
    this.group.add(parkGround);

    // Photo-matched Terracotta Brick-Red Outer Perimeter Jogging Track Ring (#8c423c)!
    const trackMat = new THREE.MeshStandardMaterial({
      map: createAcrylicSportTexture('#8c423c', 6, 9),
      roughness: 0.86,
      metalness: 0.02,
    });
    trackMat.userData.shelteredUnderBridge = true;
    const trackSlab = new THREE.Mesh(new THREE.BoxGeometry(27.5, 0.03, 39.5), trackMat);
    trackSlab.position.y = -0.025;
    trackSlab.receiveShadow = true;
    this.group.add(trackSlab);

    // Photo-matched Forest-Sage Green Inner Sports Apron (#4d7863)!
    const sageApronMat = new THREE.MeshStandardMaterial({
      map: createAcrylicSportTexture('#4d7863', 5, 8),
      roughness: 0.85,
      metalness: 0.02,
    });
    sageApronMat.userData.shelteredUnderBridge = true;
    const sageApron = new THREE.Mesh(new THREE.BoxGeometry(22.5, 0.032, 33.5), sageApronMat);
    sageApron.position.y = -0.018;
    sageApron.receiveShadow = true;
    this.group.add(sageApron);

    // Photo-matched Sky-Blue Street Volleyball Playing Court (#2b7cb3)!
    const blueCourtMat = new THREE.MeshStandardMaterial({
      map: createAcrylicSportTexture('#2b7cb3', 4, 7),
      roughness: 0.84,
      metalness: 0.02,
    });
    blueCourtMat.userData.shelteredUnderBridge = true;
    const courtSlab = new THREE.Mesh(
      new THREE.BoxGeometry(COURT.WIDTH + 0.16, 0.034, COURT.LENGTH + 0.16),
      blueCourtMat
    );
    courtSlab.position.y = -0.012;
    courtSlab.receiveShadow = true;
    addInvertedHullOutline(courtSlab, { color: 0x0f172a, thickness: 0.022, distanceScale: 0.001 });
    this.group.add(courtSlab);

    addStandardCourtLines(this.group, 0xffffff, 0.078, 0.008);
  }

  /**
   * Massive Overhead Taiwanese Concrete Viaduct / Expressway Bridge (Photo #2 Reference!):
   * - Clear height y = 11.4m (zero clipping or camera obstruction even on the highest sets & jump spikes!)
   * - 7 parallel longitudinal precast concrete I-beams spanning Z = -76..+76
   * - Thick tapered concrete pier cap cross-beams resting on twin chunky octagonal/chamfered piers with civic murals!
   * - Hanging industrial sodium-orange & cool-white under-bridge lamps toggling ON during 🌙 月亮 / 🌇 黃昏!
   */
  _buildConcreteViaduct() {
    const beamConcreteTex = createWeatheredConcreteTexture('#9a968c', false);
    beamConcreteTex.repeat.set(2, 10);
    const deckConcreteMat = new THREE.MeshStandardMaterial({
      map: createWeatheredConcreteTexture('#6e706d', true),
      roughness: 0.92,
      metalness: 0.04,
    });
    const beamMat = new THREE.MeshStandardMaterial({
      map: beamConcreteTex,
      roughness: 0.88,
      metalness: 0.04,
    });
    const pierMat = new THREE.MeshStandardMaterial({
      map: createWeatheredConcreteTexture('#a5a39b', true),
      roughness: 0.90,
      metalness: 0.02,
    });
    const parapetMat = createCelMaterial({ color: 0x64748b, bands: 2, shadowTint: 0x334155 });

    const deckY = 12.75; // Top slab underside sits above girders (clear beam bottom at y = 11.4m!)
    const bridgeW = 30.8; // Full semi-indoor canopy span (x in [-15.4, +15.4]) completely sheltering the court & sidelines!
    const bridgeL = 152;

    // 1. Main Overhead Concrete Expressway Deck Slab + Sloped Side Rain-Canopy Eaves & Acoustic Baffles!
    const deck = new THREE.Mesh(new THREE.BoxGeometry(bridgeW, 0.85, bridgeL), deckConcreteMat);
    deck.position.set(0, deckY + 0.42, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.group.add(deck);

    // Side concrete highway guardrails + upper acoustic rain-baffle screens shielding wind & rain along both bridge edges!
    const baffleMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.72,
      metalness: 0.18,
    });
    [-bridgeW * 0.49, bridgeW * 0.49].forEach((bx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, bridgeL), parapetMat);
      rail.position.set(bx, deckY + 1.48, 0);
      this.group.add(rail);

      // Slanted under-eave rain-drip overhang & acoustic side skirt blocking diagonal rain/wind gusts!
      const eave = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.85, bridgeL), baffleMat);
      eave.position.set(bx, deckY - 0.52, 0);
      eave.rotation.z = bx < 0 ? 0.18 : -0.18;
      eave.castShadow = true;
      this.group.add(eave);
    });

    // 2. Eight Parallel Longitudinal Precast Concrete I-Beams spanning the full 30.8m semi-indoor canopy!
    for (let i = 0; i < 8; i++) {
      const bx = -13.3 + i * 3.8;
      // Vertical beam web
      const web = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.25, bridgeL), beamMat);
      web.position.set(bx, deckY - 0.62, 0);
      web.castShadow = true;
      // Wider bottom flange creating true precast I-girder profile!
      const flange = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.28, bridgeL), beamMat);
      flange.position.set(bx, deckY - 1.22, 0); // Underside at y = 11.39m!
      flange.castShadow = true;
      this.group.add(web, flange);
    }

    // 3. Massive Twin-Column Concrete Viaduct Piers & Tapered Pier Caps at z = -54, -22, +22, +54!
    const muralMatA = new THREE.MeshStandardMaterial({ map: createPierMuralTexture(0), roughness: 0.72 });
    const muralMatB = new THREE.MeshStandardMaterial({ map: createPierMuralTexture(1), roughness: 0.72 });

    [-54, -22, 22, 54].forEach((pz, pIdx) => {
      // Heavy transverse pier cap beam supporting all 7 I-beams
      const cap = new THREE.Mesh(new THREE.BoxGeometry(24.6, 1.55, 2.35), pierMat);
      cap.position.set(0, 10.65, pz);
      cap.castShadow = true;
      this.group.add(cap);

      // Sloped concrete corbel haunches beneath the outer edges of the pier cap (just like Photo #2!)
      [-10.2, 10.2].forEach((hx) => {
        const haunch = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.85, 2.2), pierMat);
        haunch.position.set(hx, 9.65, pz);
        haunch.rotation.z = hx < 0 ? -0.26 : 0.26;
        this.group.add(haunch);
      });

      // Twin thick cylindrical-chamfered concrete bridge pier columns (spaced cleanly outside court width at x = ±7.8m!)
      [-7.8, 7.8].forEach((px, cIdx) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.52, 10.2, 8), pierMat);
        col.position.set(px, 5.1, pz);
        col.rotation.y = Math.PI / 8;
        col.castShadow = true;
        col.receiveShadow = true;
        this.group.add(col);

        // Decorative civic park mural panel mounted on the inner face of the main court-facing piers (z = ±22)!
        if (Math.abs(pz) === 22) {
          const panel = new THREE.Mesh(
            new THREE.BoxGeometry(2.15, 1.12, 0.08),
            (pIdx + cIdx) % 2 === 0 ? muralMatA : muralMatB
          );
          panel.position.set(px, 3.2, pz + (pz < 0 ? 1.44 : -1.44));
          this.group.add(panel);
        }
      });
    });

    // 4. Industrial Under-Bridge Hanging Floodlights (Warm Orange Sodium & Cool White LEDs for 🌙 月亮 Night mode!)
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
   * Left Side (-X): Riverside Concrete Embankment Guardrail + Smoothly Flowing River (96x96 Pure Shader, ZERO particles!)
   * + Distant Green Riverbank & Urban City Silhouette Across the Water!
   */
  _buildFlowingRiverAndEmbankment() {
    const embMat = new THREE.MeshStandardMaterial({
      map: createWeatheredConcreteTexture('#7e848d', true),
      roughness: 0.90,
    });
    const railMat = createCelMaterial({ color: 0xd1d5db, bands: 2, shadowTint: 0x475569 });

    // Concrete riverside walkway curb & stepped embankment dipping cleanly into the river
    const bankSlope = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.8, 160), embMat);
    bankSlope.position.set(-19.2, -1.25, 0);
    bankSlope.rotation.z = 0.28;
    this.group.add(bankSlope);

    // Metallic riverfront pedestrian safety guardrail along x = -17.4
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 148), railMat);
    topRail.position.set(-17.4, 1.08, 0);
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 148), railMat);
    midRail.position.set(-17.4, 0.58, 0);
    this.group.add(topRail, midRail);
    for (let z = -66; z <= 66; z += 4.4) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.12, 6), railMat);
      post.position.set(-17.4, 0.56, z);
      this.group.add(post);
    }

    // Smoothly Flowing River Surface (96 x 96 high-subdivision directional wave shader, ZERO particles!)
    this.riverUniforms = {
      uTime: { value: 0 },
      uWaveAmp: { value: 0.45 },
      uDeepColor: { value: new THREE.Color(0x0c4a6e) },
      uShallowColor: { value: new THREE.Color(0x0ea5a4) },
      uSkyReflect: { value: new THREE.Color(0x93c5fd) },
      uLightColor: { value: new THREE.Color(0xfffbeb) },
      uLightDir: { value: new THREE.Vector3(-0.62, 0.45, -0.64).normalize() },
    };
    const riverMat = new THREE.ShaderMaterial({
      uniforms: this.riverUniforms,
      side: THREE.FrontSide,
      vertexShader: `
        uniform float uTime;
        uniform float uWaveAmp;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vDistBank;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          // Smooth river current rolling along -Z with gentle transverse swells!
          float w1 = sin(wp.z * 0.34 + uTime * 1.85) * 0.09 * uWaveAmp;
          float w2 = sin(wp.z * 0.68 - wp.x * 0.25 + uTime * 2.45) * 0.045 * uWaveAmp;
          float w3 = cos(wp.x * 0.52 + wp.z * 0.18 - uTime * 1.4) * 0.03 * uWaveAmp;
          wp.y += w1 + w2 + w3;
          float dHdx = -0.25 * cos(wp.z * 0.68 - wp.x * 0.25 + uTime * 2.45) * 0.045 * uWaveAmp
                     - 0.52 * sin(wp.x * 0.52 + wp.z * 0.18 - uTime * 1.4) * 0.03 * uWaveAmp;
          float dHdz = 0.34 * cos(wp.z * 0.34 + uTime * 1.85) * 0.09 * uWaveAmp
                     + 0.68 * cos(wp.z * 0.68 - wp.x * 0.25 + uTime * 2.45) * 0.045 * uWaveAmp;
          vNormal = normalize(vec3(-dHdx, 1.0, -dHdz));
          vWorldPos = wp.xyz;
          vDistBank = clamp((-20.0 - wp.x) / 28.0, 0.0, 1.0);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uSkyReflect;
        uniform vec3 uLightColor;
        uniform vec3 uLightDir;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vDistBank;
        void main() {
          vec3 N = normalize(vNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uLightDir);
          vec3 col = mix(uShallowColor, uDeepColor, smoothstep(0.0, 0.75, vDistBank));
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
          col = mix(col, uSkyReflect, clamp(fresnel * 0.55, 0.0, 0.62));
          vec3 H = normalize(L + V);
          col += uLightColor * (pow(max(dot(N, H), 0.0), 48.0) * 0.35 + pow(max(dot(N, H), 0.0), 180.0) * 0.95);
          // Subtle soft white river edge ripple right against the concrete embankment
          float bankFoam = (1.0 - smoothstep(0.0, 0.08, vDistBank)) * (0.35 + 0.25 * sin(vWorldPos.z * 0.8 + uTime * 2.5));
          col = mix(col, vec3(0.95, 0.98, 1.0), clamp(bankFoam, 0.0, 0.55));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const riverGeo = new THREE.PlaneGeometry(78, 170, 96, 96);
    riverGeo.rotateX(-Math.PI / 2);
    const riverMesh = new THREE.Mesh(riverGeo, riverMat);
    riverMesh.position.set(-59, -0.78, 0);
    this.group.add(riverMesh);

    // Opposite grassy riverbank & distant illuminated city buildings across the river (x ~ -102..-118)
    const farBank = new THREE.Mesh(
      new THREE.BoxGeometry(22, 3.2, 175),
      createCelMaterial({ color: 0x3b6e32, bands: 2, shadowTint: 0x1a3317 })
    );
    farBank.position.set(-106, 0.4, 0);
    this.group.add(farBank);

    const bldgMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
    const winMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    for (let i = 0; i < 14; i++) {
      const bz = -68 + i * 10.5;
      const bh = 12 + ((i * 7) % 18);
      const bw = 6.5 + (i % 3) * 1.8;
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 7.5), bldgMat);
      b.position.set(-114 - (i % 2) * 5, bh * 0.5, bz);
      this.group.add(b);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.55, 6.2), winMat);
      strip.position.set(-114 - (i % 2) * 5 + bw * 0.5 + 0.05, bh * 0.72, bz);
      this.group.add(strip);
    }
  }

  _buildStreetFencesGraffitiAndProps() {
    const postMat = createCelMaterial({ color: 0x475569, bands: 2 });
    const fenceMat = new THREE.MeshBasicMaterial({
      map: createChainLinkTexture(24, 4),
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Tall galvanized chain-link sports fences along BOTH sides of the under-bridge court (just like Photo #2!)
    const fenceH = 4.6;
    [-14.6, 14.6].forEach((fx) => {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(44, fenceH), fenceMat);
      panel.position.set(fx, fenceH * 0.5, 0);
      panel.rotation.y = Math.PI / 2;
      this.group.add(panel);
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 44), postMat);
      topBar.position.set(fx, fenceH, 0);
      this.group.add(topBar);
      for (let z = -22; z <= 22.1; z += 4.4) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, fenceH, 6), postMat);
        post.position.set(fx, fenceH * 0.5, z);
        this.group.add(post);
      }
    });

    // Right Side (+X): Colorful Street-Art Graffiti Concrete Retaining Wall!
    const graffitiMat = new THREE.MeshStandardMaterial({
      map: createGraffitiWallTexture(),
      roughness: 0.88,
      metalness: 0.02,
    });
    const retainWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 4.4, 72), graffitiMat);
    retainWall.position.set(19.5, 2.2, 0);
    retainWall.receiveShadow = true;
    this.group.add(retainWall);

    // Street-park wooden & steel rest benches along the right sideline
    const woodMat = createCelMaterial({ color: 0x92400e, bands: 2, shadowTint: 0x451a03 });
    [-6.5, 0.5, 7.5].forEach((bz) => {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.46, 3.2), woodMat);
      bench.position.set(11.4, 0.23, bz);
      this.group.add(bench);
    });

    // Lush riverside broadleaf park trees growing outside both fences in the open sunlight (like Photo #2!)
    [
      [-21.5, -28, 1.15],
      [-21.0, -14, 1.05],
      [-21.2, 16, 1.18],
      [-21.5, 30, 1.10],
      [23.5, -24, 1.22],
      [23.0, -8, 1.12],
      [23.2, 10, 1.20],
      [23.5, 26, 1.15],
    ].forEach(([tx, tz, sc]) => {
      const tree = createBroadleafTree(sc, { isNight: false });
      tree.position.set(tx, 0, tz);
      tree.rotation.y = Math.random() * Math.PI * 2;
      this.group.add(tree);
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
    board.position.set(0, 4.2, -19.2);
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
    // Left sideline near river fence: 2 organic rows (Row 1 seated -> Row 2 standing)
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
    // Right sideline: seated on park benches + standing behind along the fence!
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

    if (this.riverUniforms) {
      const windNorm = env ? THREE.MathUtils.clamp(env.windSpeed / 5.8, 0, 1) : 0;
      const spd = THREE.MathUtils.lerp(0.85, 1.65, windNorm);
      this.riverPhase += dt * spd;
      this.riverUniforms.uTime.value = this.riverPhase;
      this.riverUniforms.uWaveAmp.value = THREE.MathUtils.lerp(0.55, 1.45, windNorm);

      if (env?.isNight) {
        this.riverUniforms.uDeepColor.value.setHex(0x061b33);
        this.riverUniforms.uShallowColor.value.setHex(0x0f3d52);
        this.riverUniforms.uSkyReflect.value.setHex(0x6482ad);
        this.riverUniforms.uLightColor.value.setHex(0xdbeafe);
      } else if (env?.timeOfDay === 'sunset') {
        this.riverUniforms.uDeepColor.value.setHex(0x163859);
        this.riverUniforms.uShallowColor.value.setHex(0x2a6978);
        this.riverUniforms.uSkyReflect.value.setHex(0xfdba74);
        this.riverUniforms.uLightColor.value.setHex(0xffe4a8);
      } else {
        this.riverUniforms.uDeepColor.value.setHex(0x0c4a6e);
        this.riverUniforms.uShallowColor.value.setHex(0x0ea5a4);
        this.riverUniforms.uSkyReflect.value.setHex(0x93c5fd);
        this.riverUniforms.uLightColor.value.setHex(0xfffef0);
      }
    }
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
