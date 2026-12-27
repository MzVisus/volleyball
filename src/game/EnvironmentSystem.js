import * as THREE from 'three';
import { getSoftCircleParticleTexture } from './venues/VenueCommon.js';

/**
 * EnvironmentSystem — Unified Weather, Wind Physics, Time-of-Day Twinkling Night Sky, Random Lighting & Glare Engine
 *
 * Venue Categories:
 * - 'indoor'      : Weather & Wind locked (dry, zero wind); random artificial lighting enabled
 * - 'semi_indoor' : Roof shields rain/snow (court stays dry!), Wind affects ball, random artificial lighting enabled
 * - 'outdoor'     : Full Weather (wetness on rain/snow) + Wind physics; Night mode adds 1050 twinkling stars + moonlight
 */

export const TIME_OF_DAY_MODES = {
  auto: { id: 'auto', label: '場地預設', emoji: '🏟️' },
  day: { id: 'day', label: '白天', emoji: '☀️' },
  sunset: { id: 'sunset', label: '黃昏', emoji: '🌇' },
  night: { id: 'night', label: '月亮', emoji: '🌙' },
};

export const WEATHER_MODES = {
  sunny: { id: 'sunny', label: '晴天', emoji: '☀️' },
  partly_sunny: { id: 'partly_sunny', label: '半晴天', emoji: '⛅' },
  cloudy: { id: 'cloudy', label: '陰天', emoji: '☁️' },
  rain: { id: 'rain', label: '下雨', emoji: '🌧️' },
  snow: { id: 'snow', label: '下雪', emoji: '❄️' },
};

export const WIND_LEVELS = {
  none: { id: 'none', label: '無風', speed: 0.0, emoji: '🍃' },
  light: { id: 'light', label: '小風', speed: 1.8, emoji: '💨' },
  medium: { id: 'medium', label: '中風', speed: 3.6, emoji: '🌬️' },
  strong: { id: 'strong', label: '大風', speed: 5.8, emoji: '🌪️' },
};

export const LIGHTING_PROFILES = {
  normal: {
    id: 'normal',
    label: '正常照明',
    emoji: '💡',
    intensityMult: 1.0,
    exposure: 1.0,
    bloomStrength: 0.22,
    bloomThreshold: 0.93,
    glareEnabled: false,
    dimVignette: 0.0,
  },
  bright_glare: {
    id: 'bright_glare',
    label: '過亮眩光',
    emoji: '✨',
    intensityMult: 1.28,
    exposure: 1.05,
    bloomStrength: 0.34,
    bloomThreshold: 0.86,
    glareEnabled: true,
    dimVignette: 0.0,
  },
  dim_old: {
    id: 'dim_old',
    label: '昏暗老舊',
    emoji: '🕯️',
    intensityMult: 0.72,
    exposure: 0.95,
    bloomStrength: 0.20,
    bloomThreshold: 0.95,
    glareEnabled: false,
    dimVignette: 0.42,
  },
};

/**
 * Style A: Intricate 6-point hexagonal crystal snowflake with fine side-branches
 */
function createHexCrystalSnowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);

  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 24);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.90)');
  grad.addColorStop(0.5, 'rgba(225, 244, 255, 0.32)');
  grad.addColorStop(1.0, 'rgba(200, 232, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(32, 32, 24, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(32, 32);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -25);
    ctx.stroke();

    // Two pairs of delicate crystal branches along each hexagonal arm
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(-5.5, -15);
    ctx.moveTo(0, -10);
    ctx.lineTo(5.5, -15);
    ctx.moveTo(0, -17);
    ctx.lineTo(-4.5, -22);
    ctx.moveTo(0, -17);
    ctx.lineTo(4.5, -22);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Style B: Sparkling 8-point star snowflake (4 primary needle rays + 4 diagonal sparkle rays)
 */
function createOctaStarSnowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);

  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 20);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.45, 'rgba(224, 242, 254, 0.55)');
  grad.addColorStop(1.0, 'rgba(224, 242, 254, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(32, 32, 20, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(32, 32);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    const len = i % 2 === 0 ? 26 : 18;
    const w = i % 2 === 0 ? 3.2 : 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(w, 0);
    ctx.lineTo(0, 4);
    ctx.lineTo(-w, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Style C: Soft, fluffy rounded snow puff
 */
function createSoftPuffSnowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);

  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 26);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.96)');
  grad.addColorStop(0.42, 'rgba(244, 249, 255, 0.80)');
  grad.addColorStop(0.75, 'rgba(224, 240, 255, 0.30)');
  grad.addColorStop(1.0, 'rgba(224, 240, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(32, 32, 26, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class EnvironmentSystem {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.venueMeta = {
      id: 'anime_gym',
      category: 'indoor',
      hasArtificialLighting: true,
      surfaceBounceMult: 1.0,
      surfaceType: 'taraflex',
    };

    this.weather = 'partly_sunny';
    this.windLevel = 'none';
    this.timeOfDay = 'auto'; // 'auto' | 'day' | 'sunset' | 'night'
    this.windAngle = Math.PI * 0.25; // Radians in XZ plane
    this.windVec = new THREE.Vector3(0, 0, 0);
    this.lightingProfile = LIGHTING_PROFILES.normal;

    this.elapsed = 0;
    this.glareStrength = 0; // Overall active glare strength (backwards-compat)
    this.glareKind = 'none'; // 'lamp' | 'window' | 'none'
    this.glareScreenPos = { x: 0.5, y: 0.35 };
    // 3-Layer Directional Glare & Pupil Eye Adaptation State (吃燈光系統!)
    this.glareFlare = 0;       // Layer A: < 25° Starburst + Chromatic Lens Flare rings
    this.glareCore = 0;        // Layer B: < 12° (or ball-in-lamp overlap) intense localized white-out wash
    this.glareEyeAdapt = 0;    // Layer C: 0.6s ~ 1.0s pupil recovery blinding veil after looking away!
    this.glareAngleDeg = 90;   // Closest ceiling lamp view angle (degrees)
    this.glareBallOverlap = false; // True when airborne ball crosses right across an overhead lamp!

    this._baseLights = []; // Snapshot of venue's original light intensities & colors
    this._baseGroundMats = []; // Snapshot of ground materials for progressive rain-wet & snow-cover blending
    this._baseSceneBg = null;
    this._rainLines = null;
    this._rainPositions = null;
    this._rainSplashGroup = null;
    this._rainSplashes = [];
    this._snowLayers = []; // 3 distinct snowflake particle groups (Hex Crystal, 8-Point Star, Soft Puff)
    this._wetOverlayMesh = null;
    this._snowOverlayOuter = null;
    this._snowOverlayCourt = null;
    this._sunShafts = null;
    this._weatherCloudGroup = null;
    this._weatherClouds = [];
    this._sunnyCloudQuota = Math.floor(Math.random() * 3); // Randomly 0, 1, or 2 wispy clouds on ☀️ 晴天!
    this._nightSkyGroup = null;
    this._starUniforms = null;
    this._moonLight = null;
    this._nightAmbientFill = null;

    // Progressive Ground Surface Accumulation (0.0 -> 1.0 over ~18-22s, smoothly evaporates/melts when dry!)
    this.rainAccumulation = 0.0;
    this.snowAccumulation = 0.0;
    this.groundAccumulation = 0.0;

    this._buildWeatherParticles();
    this._buildWeatherSkyClouds();
    this._buildGroundAccumulationOverlays();
    this._buildStarryNightSky();
  }

  _buildWeatherParticles() {
    // 1. Slanted Rain Streak Lines (LineSegments for sharp fast raindrop streaks!)
    const rainCount = 620;
    this._rainPositions = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 38;
      const ry = Math.random() * 18;
      const rz = (Math.random() - 0.5) * 44;
      this._rainPositions[i * 6] = rx;
      this._rainPositions[i * 6 + 1] = ry;
      this._rainPositions[i * 6 + 2] = rz;
      this._rainPositions[i * 6 + 3] = rx;
      this._rainPositions[i * 6 + 4] = ry - 0.55;
      this._rainPositions[i * 6 + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this._rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xcbe8ff,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    this._rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this._rainLines.visible = false;
    this._rainLines.frustumCulled = false;
    this.group.add(this._rainLines);

    // 2. Ground Rain Splash Ripples (水花漣漪 — only visible on Outdoor wet courts!)
    this._rainSplashGroup = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(0.06, 0.11, 14);
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set((Math.random() - 0.5) * 20, 0.015, (Math.random() - 0.5) * 26);
      this._rainSplashGroup.add(m);
      this._rainSplashes.push({ mesh: m, age: Math.random(), dur: 0.36 + Math.random() * 0.25 });
    }
    this._rainSplashGroup.visible = false;
    this.group.add(this._rainSplashGroup);

    // 3. Three Distinct Snowflake Particle Groups (Hex Crystal / 8-Point Star / Soft Snow Puff!)
    //    - Container locked strictly at world origin (0, 0, 0), frustumCulled = false, huge boundingSphere
    //    - Wide 92m x 96m horizontal coverage so flakes NEVER wrap/pop inside the 90° camera view!
    //    - High spawn band y = 18..25, falling continuously until true floor contact (y <= 0.02)!
    const snowSpecs = [
      { tex: createHexCrystalSnowTexture(), count: 290, size: 0.40, baseFall: 0.72, swayAmp: 0.42, swayFreq: 0.85 },
      { tex: createOctaStarSnowTexture(), count: 240, size: 0.35, baseFall: 0.90, swayAmp: 0.32, swayFreq: 1.15 },
      { tex: createSoftPuffSnowTexture(), count: 330, size: 0.31, baseFall: 0.56, swayAmp: 0.54, swayFreq: 0.65 },
    ];
    this._snowLandedCounter = 0;
    this._snowLayers = snowSpecs.map((sp) => {
      const positions = new Float32Array(sp.count * 3);
      const seeds = new Float32Array(sp.count * 3);
      for (let i = 0; i < sp.count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 92; // x in [-46, 46]
        positions[i * 3 + 1] = 0.05 + Math.random() * 24.8; // y distributed evenly 0.05 .. 24.85
        positions[i * 3 + 2] = -54 + Math.random() * 96; // z in [-54, 42] covering deep forward vista!
        seeds[i * 3] = 0.78 + Math.random() * 0.44; // fall speed variance
        seeds[i * 3 + 1] = Math.random() * Math.PI * 2; // sway phase
        seeds[i * 3 + 2] = sp.swayFreq * (0.75 + Math.random() * 0.5); // sway freq
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      // Pre-assign oversized bounding sphere so Three.js never mis-culls dynamic flakes!
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 12, -6), 500);
      const mat = new THREE.PointsMaterial({
        map: sp.tex,
        color: 0xffffff,
        size: sp.size,
        transparent: true,
        opacity: 0.92,
        alphaTest: 0.005,
        depthWrite: false,
        depthTest: true,
        fog: false,
        blending: THREE.NormalBlending,
        sizeAttenuation: true,
      });
      const points = new THREE.Points(geo, mat);
      points.position.set(0, 0, 0);
      points.rotation.set(0, 0, 0);
      points.scale.set(1, 1, 1);
      points.visible = false;
      points.frustumCulled = false;
      points.renderOrder = 25;
      this.group.add(points);
      return { points, positions, seeds, baseFall: sp.baseFall, swayAmp: sp.swayAmp };
    });

    // 4. Sunny Warm Sunbeams (subtle additive diagonal shafts for outdoor Sunny boost!)
    this._sunShafts = new THREE.Group();
    const shaftCanvas = document.createElement('canvas');
    shaftCanvas.width = 64;
    shaftCanvas.height = 256;
    const sctx = shaftCanvas.getContext('2d');
    const sg = sctx.createLinearGradient(0, 0, 64, 0);
    sg.addColorStop(0, 'rgba(255,244,195,0)');
    sg.addColorStop(0.5, 'rgba(255,244,195,0.45)');
    sg.addColorStop(1, 'rgba(255,244,195,0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 64, 256);
    sctx.globalCompositeOperation = 'destination-in';
    const vg = sctx.createLinearGradient(0, 0, 0, 256);
    vg.addColorStop(0, 'rgba(255,255,255,0.8)');
    vg.addColorStop(1, 'rgba(255,255,255,0)');
    sctx.fillStyle = vg;
    sctx.fillRect(0, 0, 64, 256);
    const shaftTex = new THREE.CanvasTexture(shaftCanvas);
    const shaftMat = new THREE.MeshBasicMaterial({
      map: shaftTex,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    [-8, -2, 4, 10].forEach((z) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 22), shaftMat);
      m.position.set(-4, 7.5, z);
      m.rotation.z = -0.35;
      m.rotation.y = 0.25;
      this._sunShafts.add(m);
    });
    this._sunShafts.visible = false;
    this.group.add(this._sunShafts);
  }

  /**
   * Shared Soft Atmospheric Sky Clouds (for outdoor & semi-indoor venues without bespoke cloud layers):
   * - ☀️ 晴天 (sunny): Randomly shows 0, 1, or 2 crisp soft clouds (clear open sky!)
   * - ⛅ 半晴天 (partly_sunny): Shows 4–5 light scattered clouds
   * - ☁️ 陰天 / 🌧️ 下雨 / ❄️ 下雪: Shows full 7-cloud overcast canopy tinted to match the weather!
   */
  _buildWeatherSkyClouds() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 128);
    [
      [68, 76, 48],
      [114, 58, 58],
      [162, 68, 50],
      [198, 82, 36],
      [44, 84, 34],
    ].forEach(([cx, cy, r]) => {
      const g = ctx.createRadialGradient(cx, cy - r * 0.14, 4, cx, cy, r);
      g.addColorStop(0.0, 'rgba(255, 255, 255, 0.90)');
      g.addColorStop(0.55, 'rgba(240, 247, 255, 0.50)');
      g.addColorStop(1.0, 'rgba(224, 238, 255, 0.0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    });
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;

    this._weatherCloudGroup = new THREE.Group();
    const specs = [
      { ang: -1.62, dist: 82, y: 31, sx: 38, sy: 16 },
      { ang: -1.12, dist: 86, y: 34, sx: 42, sy: 17 },
      { ang: -2.08, dist: 84, y: 29, sx: 36, sy: 15 },
      { ang: -0.62, dist: 85, y: 32, sx: 40, sy: 16 },
      { ang: 0.45, dist: 88, y: 33, sx: 42, sy: 17 },
      { ang: 1.75, dist: 84, y: 31, sx: 38, sy: 16 },
      { ang: 2.65, dist: 86, y: 30, sx: 40, sy: 16 },
    ];
    specs.forEach((sp, idx) => {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.78,
        alphaTest: 0.01,
        depthWrite: false,
        fog: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(Math.cos(sp.ang) * sp.dist, sp.y, Math.sin(sp.ang) * sp.dist);
      sprite.scale.set(sp.sx, sp.sy, 1);
      this._weatherCloudGroup.add(sprite);
      this._weatherClouds.push({ sprite, ang: sp.ang, dist: sp.dist, baseY: sp.y, speed: 0.006 + idx * 0.0012 });
    });
    this._weatherCloudGroup.visible = false;
    this.group.add(this._weatherCloudGroup);
  }

  /**
   * Progressive Wet-Gloss & Snow-Blanket Ground Overlays (strictly below y=0.006 court lines so lines stay visible!):
   * - Rain Wetness: PBR sheet whose roughness drops 0.85 -> 0.15 with glossy light sheen & wet darkening!
   * - Snow Cover: Matte snowy frost sheet (roughness 0.92, #f4f8ff) settling softly across court & surroundings!
   */
  _buildGroundAccumulationOverlays() {
    // 1. Glossy Rain-Wet Specular Sheen Sheet (sits at y = 0.0025 under white court lines!)
    const wetMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.85,
      metalness: 0.0,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this._wetOverlayMesh = new THREE.Mesh(new THREE.PlaneGeometry(42, 54), wetMat);
    this._wetOverlayMesh.rotation.x = -Math.PI / 2;
    this._wetOverlayMesh.position.y = 0.0025;
    this._wetOverlayMesh.visible = false;
    this.group.add(this._wetOverlayMesh);

    // 2. Powdery Snow Cover Blanket (matte roughness 0.92, pure snow #f4f8ff, subtly reveals court lines!)
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xf4f8ff,
      roughness: 0.92,
      metalness: 0.0,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this._snowOverlayOuter = new THREE.Mesh(new THREE.PlaneGeometry(96, 108), snowMat);
    this._snowOverlayOuter.rotation.x = -Math.PI / 2;
    this._snowOverlayOuter.position.y = 0.003;
    this._snowOverlayOuter.visible = false;
    this.group.add(this._snowOverlayOuter);
  }

  /**
   * Dynamic Night Sky System (active on Night venues & whenever Time-of-Day === 'night'):
   * - Deep velvet night gradient sky dome
   * - 1,050 twinkling multi-color stars (pure white, pale ice-blue, warm gold) rendered via custom circular-disc shader!
   * - Luminous soft night Moon sprite + gentle cool moonlight DirectionalLight!
   */
  _buildStarryNightSky() {
    this._nightSkyGroup = new THREE.Group();
    this._nightSkyGroup.visible = false;

    // 1. Deep Night Velvet Sky Dome (only shown when overriding daytime venues into Night mode!)
    const nightDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 horizon = vec3(0.08, 0.13, 0.25);
          vec3 mid = vec3(0.04, 0.07, 0.16);
          vec3 zenith = vec3(0.012, 0.022, 0.065);
          vec3 col = mix(horizon, mid, smoothstep(0.0, 0.32, h));
          col = mix(col, zenith, smoothstep(0.28, 0.9, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this._nightDomeMesh = new THREE.Mesh(new THREE.SphereGeometry(132, 28, 18), nightDomeMat);
    this._nightDomeMesh.frustumCulled = false;
    this._nightSkyGroup.add(this._nightDomeMesh);

    // 2. 1,050 Twinkling Celestial Stars (pure white, ice-blue, warm yellow — smooth circular alpha, ZERO squares!)
    const starCount = 1050;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const phases = new Float32Array(starCount);
    const twinkleAmps = new Float32Array(starCount);

    const starPalette = [
      new THREE.Color(0xffffff), // Pure white
      new THREE.Color(0xf8fafc), // Crisp white
      new THREE.Color(0xbae6fd), // Pale ice-blue
      new THREE.Color(0x93c5fd), // Cool blue star
      new THREE.Color(0xfef08a), // Warm golden star
    ];

    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      // Distribute across upper celestial hemisphere (elevation 8° to 90°)
      const elev = 0.14 + Math.pow(Math.random(), 0.72) * (Math.PI * 0.5 - 0.14);
      const r = 118 + Math.random() * 10;
      positions[i * 3] = r * Math.cos(elev) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(elev);
      positions[i * 3 + 2] = r * Math.cos(elev) * Math.sin(theta);

      const c = starPalette[i % starPalette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;

      // Varied magnitudes: mostly pinpoint stars + ~15% brighter hero stars
      sizes[i] = Math.random() < 0.15 ? 4.2 + Math.random() * 3.0 : 1.6 + Math.random() * 2.2;
      phases[i] = Math.random() * Math.PI * 2;
      // ~70% of stars carry gentle breathing twinkle
      twinkleAmps[i] = Math.random() < 0.70 ? 0.35 + Math.random() * 0.45 : 0.08;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    starGeo.setAttribute('aTwinkle', new THREE.BufferAttribute(twinkleAmps, 1));

    this._starUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uOpacity: { value: 1.0 },
    };
    const starMat = new THREE.ShaderMaterial({
      uniforms: this._starUniforms,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        attribute float aTwinkle;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = color;
          float pulse = 1.0 - aTwinkle * (0.5 + 0.5 * sin(uTime * (1.4 + aTwinkle * 2.6) + aPhase));
          vAlpha = pulse;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (0.85 + pulse * 0.3);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec2 d = gl_PointCoord - vec2(0.5);
          float dist = length(d);
          if (dist > 0.5) discard;
          float core = smoothstep(0.5, 0.08, dist);
          float alpha = core * core * vAlpha * uOpacity;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(vColor, alpha);
        }
      `,
    });
    const starPoints = new THREE.Points(starGeo, starMat);
    starPoints.frustumCulled = false;
    this._nightSkyGroup.add(starPoints);

    // 3. Soft Glowing Night Moon Sprite + Subtle Cool Moonlight!
    const moonMat = new THREE.SpriteMaterial({
      map: getSoftCircleParticleTexture(),
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.92,
      alphaTest: 0.01,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const moonHaloMat = new THREE.SpriteMaterial({
      map: getSoftCircleParticleTexture(),
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.34,
      alphaTest: 0.01,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const moonPos = new THREE.Vector3(46, 56, -86);
    const moonDisc = new THREE.Sprite(moonMat);
    moonDisc.position.copy(moonPos);
    moonDisc.scale.set(11, 11, 1);
    const moonHalo = new THREE.Sprite(moonHaloMat);
    moonHalo.position.copy(moonPos);
    moonHalo.scale.set(34, 34, 1);
    this._nightSkyGroup.add(moonHalo, moonDisc);

    this._moonLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    this._moonLight.position.set(22, 30, -34);
    this._nightSkyGroup.add(this._moonLight);

    this._nightAmbientFill = new THREE.HemisphereLight(0x60a5fa, 0x0f172a, 0.42);
    this._nightSkyGroup.add(this._nightAmbientFill);

    // Overhead outdoor stadium night floodlight pool so Night (🌙 月亮) mode illuminates the court cleanly!
    this._nightFloodLight = new THREE.PointLight(0xfff5dc, 1.45, 42, 1.1);
    this._nightFloodLight.position.set(0, 12.5, 0);
    this._nightSkyGroup.add(this._nightFloodLight);

    this.group.add(this._nightSkyGroup);
  }

  /**
   * Snapshot original light intensities/colors whenever a venue is mounted so
   * Weather + Random Lighting modifiers can cleanly multiply without cumulative drift!
   */
  bindVenue(venue, venueMeta) {
    this.venueMeta = {
      id: venueMeta?.id || 'anime_gym',
      category: venueMeta?.category || 'indoor',
      hasArtificialLighting: Boolean(venueMeta?.hasArtificialLighting),
      allowRandomGlare: venueMeta?.allowRandomGlare,
      hasDirectLampGlare: Boolean(venueMeta?.hasDirectLampGlare),
      hasClerestoryWindows: Boolean(venueMeta?.hasClerestoryWindows),
      lampGlareScale: venueMeta?.lampGlareScale ?? 1.0,
      surfaceBounceMult: venueMeta?.surfaceBounceMult ?? 1.0,
      surfaceType: venueMeta?.surfaceType || 'hardwood',
      isNightVenue: Boolean(venueMeta?.isNightVenue),
      windAttenuation: venueMeta?.windAttenuation ?? 1.0,
      shelterHalfWidth: venueMeta?.shelterHalfWidth || venueMeta?.bridgeShelterHalfWidth || 0,
      shelterHalfLength: venueMeta?.shelterHalfLength || (venueMeta?.bridgeShelterHalfWidth ? 260 : 0),
      shelterRoofY: venueMeta?.shelterRoofY || venueMeta?.bridgeDeckY || 0,
    };
    this.activeVenue = venue;
    this._baseLights = [];
    this._baseGroundMats = [];
    this.rainAccumulation = 0.0;
    this.snowAccumulation = 0.0;
    this.groundAccumulation = 0.0;

    const seenMats = new Set();
    if (venue && venue.group) {
      venue.group.traverse((obj) => {
        if (obj.isLight) {
          this._baseLights.push({
            light: obj,
            baseIntensity: obj.intensity,
            baseColor: obj.color.clone(),
            baseGroundColor: obj.groundColor ? obj.groundColor.clone() : null,
            basePosition: obj.position ? obj.position.clone() : null,
          });
        }
        // Collect ground / court floor materials (wide horizontal meshes sitting near y = 0, excluding lines & sky!)
        if (obj.isMesh && obj.material && !seenMats.has(obj.material) && obj.geometry) {
          if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
          const bb = obj.geometry.boundingBox;
          const size = bb ? new THREE.Vector3() : null;
          if (bb) bb.getSize(size);
          // Compute true top-surface world Y (accounting for rotated PlaneGeometry vs flat BoxGeometry)
          const isRotPlane = Math.abs(obj.rotation.x + Math.PI / 2) < 0.1;
          const worldTopY = isRotPlane ? obj.position.y : obj.position.y + (bb ? bb.max.y : 0);
          const isGroundLevel = worldTopY <= 0.15 && worldTopY >= -0.5;
          const horizSpan = size ? Math.max(size.x, size.y, size.z) : 0;
          const isNotThinLine = size ? (size.x > 1.2 && (size.y > 1.2 || size.z > 1.2)) : false;
          if (
            isGroundLevel &&
            horizSpan >= 7.0 &&
            isNotThinLine &&
            obj.material.color &&
            !obj.material.isMeshBasicMaterial &&
            !obj.material.isShaderMaterial
          ) {
            seenMats.add(obj.material);
            const cu = obj.material.userData?.celUniforms || null;
            this._baseGroundMats.push({
              mat: obj.material,
              baseColor: obj.material.color.clone(),
              baseRoughness: typeof obj.material.roughness === 'number' ? obj.material.roughness : 0.85,
              baseMetalness: typeof obj.material.metalness === 'number' ? obj.material.metalness : 0.0,
              celUniforms: cu,
              baseSpecStrength: cu ? cu.uSpecStrength.value : 0.12,
              baseSpecThreshold: cu ? cu.uSpecThreshold.value : 0.92,
            });
          }
        }
      });
    }

    // Snapshot venue's original Sky Shader colors & sun direction so Day / Sunset / Auto can cleanly switch!
    if (venue && venue.skyUniforms) {
      const u = venue.skyUniforms;
      const flareDist = venue.skyFlareSprite ? venue.skyFlareSprite.position.length() : 96;
      this._baseSky = {
        zenith: u.uZenith.value.clone(),
        mid: u.uMid.value.clone(),
        horizon: u.uHorizon.value.clone(),
        sunColor: u.uSunColor.value.clone(),
        sunGlow: u.uSunGlowColor.value.clone(),
        sunDir: u.uSunDir.value.clone(),
        flareDist,
      };
    } else {
      this._baseSky = null;
    }

    this._baseSceneBg = this.scene.background ? this.scene.background.clone() : null;
    this._baseFogColor = this.scene.fog ? this.scene.fog.color.clone() : null;
    this._baseFogNear = this.scene.fog ? this.scene.fog.near : null;
    this._baseFogFar = this.scene.fog ? this.scene.fog.far : null;

    this._recomputeWindVector();
    this._applyLightingAndWeatherVisuals();
    this._purgeParticlesInsideShelter();
  }

  _isInsideShelter(x, y, z) {
    const hw = this.venueMeta.shelterHalfWidth || 0;
    const hl = this.venueMeta.shelterHalfLength || 0;
    const ry = this.venueMeta.shelterRoofY || 0;
    if (hw <= 0 || hl <= 0 || ry <= 0) return false;
    return y <= ry && Math.abs(x) <= hw && Math.abs(z) <= hl;
  }

  _pickUnshelteredXZ(rangeX = 56, minZ = -28, spanZ = 56) {
    const hw = this.venueMeta.shelterHalfWidth || 0;
    const hl = this.venueMeta.shelterHalfLength || 0;
    for (let attempt = 0; attempt < 8; attempt++) {
      let x = (Math.random() - 0.5) * rangeX;
      let z = minZ + Math.random() * spanZ;
      if (hw <= 0 || hl <= 0 || Math.abs(x) > hw + 0.65 || Math.abs(z) > hl + 0.65) {
        return { x, z };
      }
    }
    // Fallback strictly outside the shelter side overhang (left/right of bridge or roof)
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = side * (hw + 1.0 + Math.random() * Math.max(10, rangeX * 0.5 - hw - 1.5));
    const z = minZ + Math.random() * spanZ;
    return { x, z };
  }

  _purgeParticlesInsideShelter() {
    const hw = this.venueMeta.shelterHalfWidth || 0;
    const hl = this.venueMeta.shelterHalfLength || 0;
    const ry = this.venueMeta.shelterRoofY || 0;
    if (hw <= 0 || hl <= 0 || ry <= 0) return;

    if (this._rainPositions) {
      const arr = this._rainPositions;
      for (let i = 0; i < arr.length; i += 6) {
        if (this._isInsideShelter(arr[i], arr[i + 1], arr[i + 2])) {
          const p = this._pickUnshelteredXZ(56, -28, 56);
          const y = 0.5 + Math.random() * 18.5;
          arr[i] = p.x;
          arr[i + 1] = y;
          arr[i + 2] = p.z;
          arr[i + 3] = p.x;
          arr[i + 4] = y + 0.6;
          arr[i + 5] = p.z;
        }
      }
      if (this._rainLines?.geometry?.attributes?.position) {
        this._rainLines.geometry.attributes.position.needsUpdate = true;
      }
    }

    for (const layer of this._snowLayers) {
      const arr = layer.positions;
      for (let i = 0; i < arr.length; i += 3) {
        if (this._isInsideShelter(arr[i], arr[i + 1], arr[i + 2])) {
          const p = this._pickUnshelteredXZ(92, -54, 96);
          arr[i] = p.x;
          arr[i + 1] = 0.5 + Math.random() * 23.5;
          arr[i + 2] = p.z;
        }
      }
      layer.points.geometry.attributes.position.needsUpdate = true;
    }
  }

  setWeather(weatherId) {
    this.weather = WEATHER_MODES[weatherId] ? weatherId : 'partly_sunny';
    // Re-roll random clear-sky cloud count (0, 1, or 2 wispy clouds!) whenever selecting ☀️ 晴天!
    if (this.weather === 'sunny') {
      this._sunnyCloudQuota = Math.floor(Math.random() * 3);
    }
    this._applyLightingAndWeatherVisuals();
    if (this.weather === 'rain' || this.weather === 'snow') {
      this._purgeParticlesInsideShelter();
    }
  }

  setWindLevel(windId) {
    this.windLevel = WIND_LEVELS[windId] ? windId : 'none';
    this._recomputeWindVector();
  }

  setTimeOfDay(todId) {
    this.timeOfDay = TIME_OF_DAY_MODES[todId] ? todId : 'auto';
    this._applyLightingAndWeatherVisuals();
  }

  isEffectiveNight() {
    if (this.venueMeta.category === 'indoor') return false;
    if (this.timeOfDay === 'night') return true;
    if (this.timeOfDay === 'day' || this.timeOfDay === 'sunset') return false;
    return Boolean(this.venueMeta.isNightVenue);
  }

  /**
   * Called at the start of every match:
   * - Rolls random wind heading (so crosswind / tailwind / headwind varies naturally each match)
   * - Rolls Random Artificial Lighting (60% Normal / 20% Bright Glare / 20% Dim Old) for artificially lit venues!
   */
  rollMatchConditions(forceNormalLighting = false) {
    // Random horizontal wind direction biased slightly toward cross-court angles for fun curved trajectories!
    const angles = [0.25, 0.75, 1.35, 1.9, 2.55, -0.35, -0.95, -1.55, -2.25];
    this.windAngle = angles[Math.floor(Math.random() * angles.length)] + (Math.random() - 0.5) * 0.25;
    this._recomputeWindVector();

    if (forceNormalLighting || !this.venueMeta.hasArtificialLighting || this.venueMeta.allowRandomGlare === false) {
      this.lightingProfile = LIGHTING_PROFILES.normal;
    } else {
      const r = Math.random();
      if (r < 0.60) {
        this.lightingProfile = LIGHTING_PROFILES.normal;
      } else if (r < 0.80) {
        this.lightingProfile = LIGHTING_PROFILES.bright_glare;
      } else {
        this.lightingProfile = LIGHTING_PROFILES.dim_old;
      }
    }
    // Freshly roll random 0–2 cloud count for ☀️ 晴天 on every match start!
    this._sunnyCloudQuota = Math.floor(Math.random() * 3);
    this._applyLightingAndWeatherVisuals();
    return this.getStatusSummary();
  }

  _recomputeWindVector() {
    if (this.venueMeta.category === 'indoor') {
      this.windVec.set(0, 0, 0);
      return;
    }
    const cfg = WIND_LEVELS[this.windLevel] || WIND_LEVELS.none;
    const atten = typeof this.venueMeta.windAttenuation === 'number' ? this.venueMeta.windAttenuation : 1.0;
    const effSpeed = cfg.speed * atten;
    if (effSpeed <= 0.01) {
      this.windVec.set(0, 0, 0);
    } else {
      this.windVec.set(Math.cos(this.windAngle) * effSpeed, 0, Math.sin(this.windAngle) * effSpeed);
    }
  }

  _applyLightingAndWeatherVisuals() {
    const isIndoor = this.venueMeta.category === 'indoor';
    const effWeather = isIndoor ? 'partly_sunny' : this.weather;
    const effNight = this.isEffectiveNight();
    const effDay = !isIndoor && this.timeOfDay === 'day';
    const effSunset = !isIndoor && this.timeOfDay === 'sunset';
    const lp = this.venueMeta.hasArtificialLighting ? this.lightingProfile : LIGHTING_PROFILES.normal;

    // 1. Toggle weather & dynamic starry night sky layers
    this._rainLines.visible = !isIndoor && effWeather === 'rain';
    // Show rain splashes outdoors AND strictly outside the roof/bridge perimeter on semi-indoor venues!
    this._rainSplashGroup.visible = !isIndoor && effWeather === 'rain';
    this._snowLayers.forEach((l) => {
      l.points.visible = !isIndoor && effWeather === 'snow';
    });
    // Partly-sunny uses soft restrained light (no harsh sunbeams!)
    this._sunShafts.visible = false;

    // Show 1,050-star twinkling night sky + moon whenever Night mode is active on any non-indoor venue!
    if (this._nightSkyGroup) {
      this._nightSkyGroup.visible = !isIndoor && effNight;
      // Show our deep velvet night dome when overriding a daytime venue into Night (or hide if venue already has dark night sky!)
      if (this._nightDomeMesh) {
        this._nightDomeMesh.visible = !this.venueMeta.isNightVenue;
      }
      if (this._starUniforms) {
        this._starUniforms.uOpacity.value = effWeather === 'rain' ? 0.35 : effWeather === 'cloudy' ? 0.55 : 1.0;
      }
      if (this._moonLight) {
        this._moonLight.visible = !this.venueMeta.isNightVenue;
      }
      if (this._nightAmbientFill) {
        this._nightAmbientFill.visible = !this.venueMeta.isNightVenue;
      }
      if (this._nightFloodLight) {
        this._nightFloodLight.visible = !this.venueMeta.isNightVenue;
      }
    }

    // Sync venue's physical stadium floodlight cones & lamps with ☀️ 豔陽 (OFF) vs 🌙 月亮 (ON)!
    if (this.activeVenue?.floodlightCones) {
      this.activeVenue.floodlightCones.forEach((cone) => {
        cone.visible = effNight || effSunset;
      });
    }
    if (this.activeVenue?.floodlightLamps) {
      this.activeVenue.floodlightLamps.forEach((lamp) => {
        if (lamp.material?.color) {
          lamp.material.color.setHex(effNight || effSunset ? 0xfffbeb : 0x64748b);
        }
      });
    }

    // Hide daytime venue sky domes when overridden into Night mode so twinkling stars shine clearly!
    if (this.activeVenue && this.activeVenue.skyDomeMesh) {
      this.activeVenue.skyDomeMesh.visible = !effNight;
    }

    // 2. Compute weather + time-of-day lighting multipliers
    let weatherLightMult = 1.0;
    let weatherTint = null;
    let skyOvercast = 0.0;
    let skyDim = 0.0;

    if (!isIndoor) {
      if (effWeather === 'sunny') {
        // Crisp bright clear sky (0, 1, or 2 random sparse clouds!)
        weatherLightMult = effNight ? 1.0 : 1.07;
        skyOvercast = 0.0;
        skyDim = 0.0;
      } else if (effWeather === 'partly_sunny') {
        // Gentle partly-sunny light: soft moderate daylight without harsh sun glare!
        weatherLightMult = effNight ? 1.0 : 0.94;
        skyOvercast = 0.24;
        skyDim = 0.06;
      } else if (effWeather === 'cloudy') {
        weatherLightMult = 0.78;
        weatherTint = new THREE.Color(0xcbd5e1);
        skyOvercast = 0.75;
        skyDim = 0.25;
      } else if (effWeather === 'rain') {
        weatherLightMult = 0.66;
        weatherTint = new THREE.Color(0x94b4d4);
        skyOvercast = 0.92;
        skyDim = 0.48;
      } else if (effWeather === 'snow') {
        weatherLightMult = 0.84;
        weatherTint = new THREE.Color(0xdbeafe);
        skyOvercast = 0.68;
        skyDim = 0.18;
      }

      if (effNight && !this.venueMeta.isNightVenue) {
        weatherLightMult *= 0.44;
        weatherTint = new THREE.Color(0x93c5fd);
      } else if (effSunset) {
        weatherLightMult *= 0.96;
        weatherTint = new THREE.Color(0xffa95e);
      } else if (effDay) {
        weatherLightMult *= 1.06;
        weatherTint = new THREE.Color(0xfffdf2);
      }
    }

    // Sync Cloud Count & Tint for ☀️ 晴天 (random 0 / 1 / 2 wispy clouds!) vs ⛅ 半晴天 vs Overcast!
    const venueHasOwnClouds = Boolean(this.activeVenue?.skyClouds?.length);
    const cloudLimit =
      effWeather === 'sunny' ? this._sunnyCloudQuota : effWeather === 'partly_sunny' ? 4 : 99;
    const cloudTintHex = effNight
      ? 0x24344d
      : effWeather === 'rain'
      ? 0x7c8fa6
      : effWeather === 'cloudy'
      ? 0xcbd5e1
      : effSunset
      ? 0xffd6a5
      : 0xffffff;
    const cloudOpScale = effNight ? 0.28 : effWeather === 'sunny' ? 0.72 : 0.86;

    if (venueHasOwnClouds) {
      this.activeVenue.skyClouds.forEach((c, idx) => {
        if (!c?.sprite) return;
        c.sprite.visible = !isIndoor && idx < cloudLimit;
        if (c.sprite.material) {
          c.sprite.material.color.setHex(cloudTintHex);
        }
      });
    }
    if (this._weatherCloudGroup) {
      this._weatherCloudGroup.visible = !isIndoor && !venueHasOwnClouds && !effNight;
      if (this._weatherCloudGroup.visible) {
        this._weatherClouds.forEach((c, idx) => {
          c.sprite.visible = idx < cloudLimit;
          c.sprite.material.color.setHex(cloudTintHex);
          c.sprite.material.opacity = cloudOpScale;
        });
      }
    }

    // Distinct Sun Direction & Light Position between ☀️ 白天 (high overhead sun) vs 🌇 黃昏 (low golden horizon sun)!
    const daySunDir = new THREE.Vector3(-0.26, 0.78, -0.57).normalize();
    const sunsetSunDir = new THREE.Vector3(-0.44, 0.14, -0.885).normalize();

    const totalMult = lp.intensityMult * weatherLightMult;
    this._baseLights.forEach((entry) => {
      entry.light.intensity = entry.baseIntensity * totalMult;
      if (weatherTint && !isIndoor) {
        entry.light.color.copy(entry.baseColor).lerp(weatherTint, effNight ? 0.65 : effSunset || effDay ? 0.68 : 0.44);
      } else if (lp.id === 'dim_old') {
        entry.light.color.copy(entry.baseColor).lerp(new THREE.Color(0xfde68a), 0.18);
      } else {
        entry.light.color.copy(entry.baseColor);
      }
      // Shift directional sunlight angle to match High Midday Sun (白天) vs Low Horizon Sun (黃昏)!
      if (!isIndoor && entry.light.isDirectionalLight && entry.light.castShadow && entry.basePosition) {
        if (effDay) {
          entry.light.position.set(-10, 24, -14);
        } else if (effSunset) {
          entry.light.position.set(-22, 8.5, -24);
        } else {
          entry.light.position.copy(entry.basePosition);
        }
      }
    });

    // Update Sky Shader Dome colors & Sun Disc position for ☀️ 白天 vs 🌇 黃昏 vs 🏟️ 預設!
    if (this.activeVenue && this.activeVenue.skyUniforms && this._baseSky) {
      const u = this.activeVenue.skyUniforms;
      if (effDay) {
        u.uZenith.value.setHex(0x1d4ed8);
        u.uMid.value.setHex(0x60a5fa);
        u.uHorizon.value.setHex(0xe0f2fe);
        u.uSunColor.value.setHex(0xffffff);
        u.uSunGlowColor.value.setHex(0xfef9c3);
        u.uSunDir.value.copy(daySunDir);
      } else if (effSunset) {
        u.uZenith.value.setHex(0x1e245c);
        u.uMid.value.setHex(0xc44462);
        u.uHorizon.value.setHex(0xfdba74);
        u.uSunColor.value.setHex(0xfff4c2);
        u.uSunGlowColor.value.setHex(0xf97316);
        u.uSunDir.value.copy(sunsetSunDir);
      } else {
        u.uZenith.value.copy(this._baseSky.zenith);
        u.uMid.value.copy(this._baseSky.mid);
        u.uHorizon.value.copy(this._baseSky.horizon);
        u.uSunColor.value.copy(this._baseSky.sunColor);
        u.uSunGlowColor.value.copy(this._baseSky.sunGlow);
        u.uSunDir.value.copy(this._baseSky.sunDir);
      }
      u.uOvercast.value = skyOvercast;
      u.uWeatherDim.value = effNight ? 0.92 : skyDim;

      if (this.activeVenue.skyFlareSprite) {
        this.activeVenue.skyFlareSprite.position.copy(u.uSunDir.value).multiplyScalar(this._baseSky.flareDist);
        this.activeVenue.skyFlareSprite.visible = !effNight && (effWeather === 'sunny' || effWeather === 'partly_sunny');
        if (this.activeVenue.skyFlareSprite.material) {
          this.activeVenue.skyFlareSprite.material.color.setHex(effSunset ? 0xffb36b : 0xfffef0);
          this.activeVenue.skyFlareSprite.material.opacity =
            effWeather === 'sunny' ? (effSunset ? 0.72 : 0.54) : effSunset ? 0.56 : 0.34;
        }
      }
    }

    // Update scene background & fog smoothly for 🌙 月亮 (Night) / ☀️ 白天 (Day) / 🌇 黃昏 (Sunset) / Weather
    if (this.scene.background && this._baseSceneBg) {
      if (!isIndoor && effNight) {
        this.scene.background.setHex(0x060b18);
      } else if (!isIndoor && effDay) {
        this.scene.background.setHex(0x60a5fa);
      } else if (!isIndoor && effSunset) {
        this.scene.background.setHex(0x7c2d3e);
      } else {
        this.scene.background.copy(this._baseSceneBg);
      }
    }

    if (this.scene.fog && this._baseFogColor) {
      if (!isIndoor && effNight) {
        this.scene.fog.color.setHex(0x0c1528);
        this.scene.fog.near = Math.max(24, this._baseFogNear * 0.85);
        this.scene.fog.far = Math.max(72, this._baseFogFar * 0.9);
      } else if (!isIndoor && effDay) {
        this.scene.fog.color.setHex(0xcbe6ff);
        this.scene.fog.near = Math.max(46, this._baseFogNear);
        this.scene.fog.far = Math.max(122, this._baseFogFar);
      } else if (!isIndoor && effSunset) {
        this.scene.fog.color.setHex(0xc96b43);
        this.scene.fog.near = this._baseFogNear;
        this.scene.fog.far = this._baseFogFar;
      } else if (!isIndoor && (effWeather === 'rain' || effWeather === 'snow' || effWeather === 'cloudy')) {
        const fogTint = effWeather === 'snow' ? 0xbdd4eb : effWeather === 'rain' ? 0x334155 : 0x64748b;
        this.scene.fog.color.copy(this._baseFogColor).lerp(new THREE.Color(fogTint), this.venueMeta.isNightVenue ? 0.3 : 0.55);
        this.scene.fog.near = Math.max(16, this._baseFogNear * 0.72);
        this.scene.fog.far = Math.max(48, this._baseFogFar * 0.78);
      } else {
        this.scene.fog.color.copy(this._baseFogColor);
        this.scene.fog.near = this._baseFogNear;
        this.scene.fog.far = this._baseFogFar;
      }
    }
  }

  /**
   * Returns active physics modifiers consumed by BallPhysics & PlayerController
   */
  getPhysicsEnv() {
    const isIndoor = this.venueMeta.category === 'indoor';
    const isOutdoor = this.venueMeta.category === 'outdoor';
    const isWet = isOutdoor && (this.weather === 'rain' || this.weather === 'snow');
    return {
      category: this.venueMeta.category,
      weather: isIndoor ? 'partly_sunny' : this.weather,
      timeOfDay: this.timeOfDay,
      isNight: this.isEffectiveNight(),
      windVec: this.windVec,
      windSpeed: this.windVec.length(),
      isWet,
      surfaceBounceMult: this.venueMeta.surfaceBounceMult,
      surfaceType: this.venueMeta.surfaceType,
    };
  }

  getPostProcessingSettings() {
    const lp = this.venueMeta.hasArtificialLighting ? this.lightingProfile : LIGHTING_PROFILES.normal;
    const isClearSunny =
      this.venueMeta.category !== 'indoor' && !this.isEffectiveNight() && this.weather === 'sunny';
    const isSoftPartly =
      this.venueMeta.category !== 'indoor' && !this.isEffectiveNight() && this.weather === 'partly_sunny';
    const cloudyCut =
      this.venueMeta.category !== 'indoor' && this.weather !== 'sunny' && this.weather !== 'partly_sunny' ? -0.04 : 0;
    const isDimVenue = Boolean(this.venueMeta?.isDimVenue);
    return {
      exposure: isDimVenue
        ? 0.86
        : THREE.MathUtils.clamp(lp.exposure + (isClearSunny ? 0.02 : isSoftPartly ? -0.01 : 0) + cloudyCut, 0.95, 1.05),
      bloomStrength: THREE.MathUtils.clamp(lp.bloomStrength, 0.20, 0.35),
      bloomThreshold: THREE.MathUtils.clamp(lp.bloomThreshold, 0.85, 0.95),
      dimVignette: isDimVenue ? Math.max(0.36, lp.dimVignette) : lp.dimVignette,
      glareEnabled: lp.glareEnabled,
    };
  }

  getWindArrowChar() {
    if (this.windVec.lengthSq() < 0.01) return '';
    // Player faces -Z (up on screen), +X is right on screen
    const vx = this.windVec.x;
    const vz = this.windVec.z;
    const ang = Math.atan2(-vz, vx); // 0 = right, PI/2 = forward (-Z)
    const dirs = ['→', '↗', '↑', '↖', '←', '↙', '↓', '↘'];
    const idx = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8;
    return dirs[idx];
  }

  getStatusSummary() {
    const isIndoor = this.venueMeta.category === 'indoor';
    const isSemi = this.venueMeta.category === 'semi_indoor';
    const wMeta = WEATHER_MODES[this.weather] || WEATHER_MODES.partly_sunny;
    const windMeta = WIND_LEVELS[this.windLevel] || WIND_LEVELS.none;
    const lp = this.venueMeta.hasArtificialLighting ? this.lightingProfile : null;
    const env = this.getPhysicsEnv();

    const parts = [];
    if (isIndoor) {
      parts.push('🏠 室內無風雨');
    } else {
      if (this.isEffectiveNight()) {
        parts.push('🌙 月亮星空');
      } else if (this.timeOfDay === 'sunset') {
        parts.push('🌇 黃昏');
      } else if (this.timeOfDay === 'day') {
        parts.push('☀️ 白天');
      }
      parts.push(`${wMeta.emoji} ${wMeta.label}${isSemi ? '(乾地)' : env.isWet ? '(濕滑)' : ''}`);
      parts.push(`${windMeta.emoji} ${windMeta.label}${this.getWindArrowChar()}`);
    }
    if (lp) {
      parts.push(`${lp.emoji} ${lp.label}`);
    }
    return {
      text: parts.join(' ｜ '),
      lightingId: lp ? lp.id : 'normal',
      lightingLabel: lp ? lp.label : '',
      isWet: env.isWet,
      windSpeed: env.windSpeed,
    };
  }

  /**
   * 3-Layer Directional Glare & Eye Adaptation Engine ("抬頭吃燈光 / 被頂燈閃到"):
   * - ONLY activates on glare-enabled indoor gyms (strictly ZERO on Nationals Arena & Sunset Dim Gym!)
   * - Global Bloom stays clean & low so white volleyballs and court lines NEVER overexpose!
   * - Layer A (angle < 25°): Dynamic Cross Starburst & Chromatic Lens Flare rings pinned to the lamp
   * - Layer B (angle < 12° or high ball crossing across lamp): Localized white-out radial flash swallowing lamp vicinity
   * - Layer C (Eye Adaptation): Fast flash-in (~0.12s) + realistic 0.6s ~ 1.0s pupil recovery decay after looking down!
   */
  _updateCameraGlare(camera, dt, ballPos = null) {
    const allowLampGlare =
      Boolean(this.venueMeta?.hasDirectLampGlare) &&
      Boolean(this.activeVenue?.lightFixturePositions?.length);
    const allowWindowGlare =
      Boolean(this.venueMeta?.hasClerestoryWindows) &&
      !this.venueMeta?.isNightVenue &&
      Boolean(this.activeVenue?.windowGlareSources?.length);

    if ((!allowLampGlare && !allowWindowGlare) || !camera) {
      this.glareFlare = THREE.MathUtils.lerp(this.glareFlare, 0, Math.min(1, dt * 8));
      this.glareCore = THREE.MathUtils.lerp(this.glareCore, 0, Math.min(1, dt * 6));
      this.glareEyeAdapt = Math.max(0, this.glareEyeAdapt - dt * 1.6);
      this.glareStrength = Math.max(this.glareFlare, this.glareCore, this.glareEyeAdapt);
      this.glareBallOverlap = false;
      if (this.glareStrength < 0.01) this.glareKind = 'none';
      return;
    }

    const camPos = camera.position;
    const camFwd = new THREE.Vector3();
    camera.getWorldDirection(camFwd);

    const hasAirBall = Boolean(ballPos && ballPos.y > 2.0);
    const toBall = new THREE.Vector3();
    if (hasAirBall) {
      toBall.subVectors(ballPos, camPos).normalize();
    }

    const lampScale = this.venueMeta.lampGlareScale ?? 1.0;
    let bestFlare = 0;
    let bestCore = 0;
    let bestSource = null;
    let bestKind = 'none';
    let bestAngleDeg = 90;
    let ballOverlapHit = false;
    const toSrc = new THREE.Vector3();

    // 1. Primary: Overhead Mercury/Fluorescent Ceiling Lamps (3-Layer 吃燈光 Detection!)
    if (allowLampGlare) {
      for (const pos of this.activeVenue.lightFixturePositions) {
        toSrc.subVectors(pos, camPos);
        const dist = toSrc.length();
        if (dist < 1.2) continue;
        toSrc.divideScalar(dist);

        const dot = THREE.MathUtils.clamp(camFwd.dot(toSrc), -1, 1);
        const angleDeg = Math.acos(dot) * (180 / Math.PI);
        if (angleDeg >= 27) continue;

        const distAtten = THREE.MathUtils.clamp(19 / Math.max(7, dist), 0.72, 1.18);

        // Layer A: < 25° triggers Starburst & Chromatic Lens Flare Rings!
        const flareRaw = angleDeg < 25 ? Math.pow((25 - angleDeg) / 25, 1.35) : 0;
        const flareVal = THREE.MathUtils.clamp(flareRaw * distAtten * lampScale, 0, 1.0);

        // Layer B: < 12° direct stare OR airborne volleyball passing right across the lamp (< 14° ball-lamp alignment)!
        let coreRaw = angleDeg < 12 ? Math.pow((12 - angleDeg) / 12, 1.15) : 0;
        let overlapped = false;
        if (hasAirBall && angleDeg < 24) {
          const ballLampDot = THREE.MathUtils.clamp(toBall.dot(toSrc), -1, 1);
          const ballLampDeg = Math.acos(ballLampDot) * (180 / Math.PI);
          if (ballLampDeg < 14) {
            const overlapBoost = Math.pow((14 - ballLampDeg) / 14, 1.1) * 0.92;
            coreRaw = Math.max(coreRaw, overlapBoost);
            overlapped = true;
          }
        }
        const coreVal = THREE.MathUtils.clamp(coreRaw * distAtten * lampScale, 0, 1.0);

        const score = coreVal * 1.4 + flareVal;
        if (score > bestCore * 1.4 + bestFlare) {
          bestFlare = flareVal;
          bestCore = coreVal;
          bestSource = pos;
          bestKind = 'lamp';
          bestAngleDeg = angleDeg;
          ballOverlapHit = overlapped;
        }
      }
    }

    // 2. Secondary: Daytime High Side Clerestory Windows (warm sunlit lens flare when looking up toward windows!)
    if (allowWindowGlare && camFwd.y > 0.04) {
      for (const pos of this.activeVenue.windowGlareSources) {
        toSrc.subVectors(pos, camPos);
        const dist = toSrc.length();
        if (dist < 1.5) continue;
        toSrc.divideScalar(dist);
        const dot = THREE.MathUtils.clamp(camFwd.dot(toSrc), -1, 1);
        const angleDeg = Math.acos(dot) * (180 / Math.PI);
        if (angleDeg >= 26) continue;

        const flareVal = THREE.MathUtils.clamp(Math.pow((26 - angleDeg) / 26, 1.5) * 0.72, 0, 0.75);
        const coreVal = angleDeg < 12 ? THREE.MathUtils.clamp(Math.pow((12 - angleDeg) / 12, 1.35) * 0.52, 0, 0.55) : 0;
        if (coreVal * 1.4 + flareVal > bestCore * 1.4 + bestFlare) {
          bestFlare = flareVal;
          bestCore = coreVal;
          bestSource = pos;
          bestKind = 'window';
          bestAngleDeg = angleDeg;
          ballOverlapHit = false;
        }
      }
    }

    // Asymmetric Attack / Release for Realistic Human Retina Flash & Pupil Adaptation (0.6s ~ 1.0s recovery!):
    // - Layer A (Lens Flare/Starburst): fast snap in (14/s), brisk lens-exit fade (6.5/s)
    this.glareFlare = THREE.MathUtils.lerp(
      this.glareFlare,
      bestFlare,
      Math.min(1, dt * (bestFlare > this.glareFlare ? 14 : 6.5))
    );
    // - Layer B (Core White-Out Wash): instant blinding flash (15/s), smooth halo fade (4.2/s)
    this.glareCore = THREE.MathUtils.lerp(
      this.glareCore,
      bestCore,
      Math.min(1, dt * (bestCore > this.glareCore ? 15 : 4.2))
    );
    // - Layer C (Pupil Eye Adaptation Veil): rises quickly when directly hit by bulb, recovers over 0.65s ~ 0.95s!
    const targetAdapt = Math.max(bestCore * 0.95, bestFlare * 0.35);
    if (targetAdapt > this.glareEyeAdapt) {
      this.glareEyeAdapt = THREE.MathUtils.lerp(this.glareEyeAdapt, targetAdapt, Math.min(1, dt * 11));
    } else {
      // Smooth 0.78s exponential pupil dark-adaptation recovery!
      this.glareEyeAdapt = Math.max(0, this.glareEyeAdapt * Math.exp(-dt * 2.55) - dt * 0.18);
    }

    this.glareAngleDeg = bestAngleDeg;
    this.glareBallOverlap = ballOverlapHit;
    this.glareStrength = Math.max(this.glareFlare, this.glareCore, this.glareEyeAdapt);

    if (bestSource && (this.glareFlare > 0.02 || this.glareCore > 0.02)) {
      this.glareKind = bestKind;
      const proj = bestSource.clone().project(camera);
      this.glareScreenPos.x = THREE.MathUtils.clamp((proj.x + 1) * 0.5, 0.04, 0.96);
      this.glareScreenPos.y = THREE.MathUtils.clamp((1 - proj.y) * 0.5, 0.04, 0.84);
    } else if (this.glareStrength < 0.015) {
      this.glareKind = 'none';
    }
  }

  update(dt, camera = null, ballPos = null) {
    this.elapsed += dt;
    const wx = this.windVec.x;
    const wz = this.windVec.z;
    const isSemi = this.venueMeta.category === 'semi_indoor';

    // 1. Update Rain Streaks (strictly blocked under WindRainCourt roof & Under-Bridge highway deck!)
    if (this._rainLines.visible) {
      const arr = this._rainPositions;
      const fallVy = 17.5;
      const streakDt = 0.036;
      for (let i = 0; i < arr.length; i += 6) {
        let x = arr[i] + wx * dt * 1.45;
        let y = arr[i + 1] - fallVy * dt;
        let z = arr[i + 2] + wz * dt * 1.45;
        const hitShelter = this._isInsideShelter(x, y, z);
        if (y < 0.05 || hitShelter) {
          const p = this._pickUnshelteredXZ(56, -28, 56);
          x = p.x;
          z = p.z;
          y = 14.5 + Math.random() * 5.0;
        }
        if (x > 28) x -= 56;
        if (x < -28) x += 56;
        if (z > 28) z -= 56;
        if (z < -28) z += 56;
        // Post-wrap guard: never allow a wrapped raindrop inside a sheltered roof/bridge!
        if (this._isInsideShelter(x, y, z)) {
          const p = this._pickUnshelteredXZ(56, -28, 56);
          x = p.x;
          z = p.z;
        }

        arr[i] = x;
        arr[i + 1] = y;
        arr[i + 2] = z;
        arr[i + 3] = x - wx * streakDt * 1.3;
        arr[i + 4] = y + fallVy * streakDt;
        arr[i + 5] = z - wz * streakDt * 1.3;
      }
      this._rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // 2. Update Ground Rain Splash Ripples (Outdoor & unsheltered perimeter outside roof/bridge!)
    if (this._rainSplashGroup.visible) {
      for (const sp of this._rainSplashes) {
        sp.age += dt / sp.dur;
        if (sp.age >= 1.0) {
          sp.age = 0;
          const p = this._pickUnshelteredXZ(42, -22, 44);
          sp.mesh.position.set(p.x, 0.015, p.z);
        }
        sp.mesh.scale.setScalar(0.5 + sp.age * 2.4);
        sp.mesh.material.opacity = (1 - sp.age) * 0.58;
      }
    }

    // 3. Update Three Distinct Snowflake Groups:
    //    - World origin (0,0,0), frustumCulled = false, ZERO lifetime/distance hide rules!
    //    - Falls continuously to y <= 0.02 outdoors, and STRICTLY blocked outside WindRainCourt roof & Under-Bridge deck!
    let landedSnowflakesThisFrame = 0;
    const isSnowVisible = this._snowLayers.length > 0 && this._snowLayers[0].points.visible;
    if (isSnowVisible) {
      for (const layer of this._snowLayers) {
        layer.points.position.set(0, 0, 0);
        layer.points.frustumCulled = false;
        const arr = layer.positions;
        const seeds = layer.seeds;
        for (let i = 0; i < arr.length; i += 3) {
          const sSpd = seeds[i];
          const phase = seeds[i + 1];
          const freq = seeds[i + 2];
          const swayX = Math.sin(this.elapsed * freq + phase) * layer.swayAmp;
          const swayZ = Math.cos(this.elapsed * freq * 0.85 + phase) * (layer.swayAmp * 0.8);
          let x = arr[i] + (wx * 0.55 + swayX) * dt;
          let y = arr[i + 1] - (layer.baseFall * sSpd) * dt;
          let z = arr[i + 2] + (wz * 0.55 + swayZ) * dt;

          const hitShelter = this._isInsideShelter(x, y, z);
          if (y <= 0.02 || hitShelter) {
            if (y <= 0.02 && !isSemi) {
              landedSnowflakesThisFrame++;
            }
            const p = this._pickUnshelteredXZ(92, -54, 96);
            x = p.x;
            z = p.z;
            // Respawn high overhead (y = 18 .. 25) so snowflakes descend across the full vertical sky!
            y = 18.0 + Math.random() * 7.0;
          }

          // Wide outer wrap bounds far outside the visible court vista (-46..46, -54..42)
          if (x > 46) x -= 92;
          if (x < -46) x += 92;
          if (z > 42) z -= 96;
          if (z < -54) z += 96;
          if (this._isInsideShelter(x, y, z)) {
            const p = this._pickUnshelteredXZ(92, -54, 96);
            x = p.x;
            z = p.z;
          }

          arr[i] = x;
          arr[i + 1] = y;
          arr[i + 2] = z;
        }
        layer.points.geometry.attributes.position.needsUpdate = true;
      }
    }

    // 4. Progressive Ground Accumulation (Rain Wetness Reflection & Snow Frost Coverage triggered by landing flakes!)
    this._updateGroundAccumulation(dt, landedSnowflakesThisFrame);

    // 5. Animate twinkling stars in Night Sky & gently drift shared weather sky clouds!
    if (this._starUniforms && this._nightSkyGroup?.visible) {
      this._starUniforms.uTime.value = this.elapsed;
    }
    if (this._weatherCloudGroup?.visible) {
      const cloudBoost = 1 + this.windVec.length() * 0.22;
      for (const c of this._weatherClouds) {
        if (!c.sprite.visible) continue;
        c.ang += dt * c.speed * cloudBoost;
        c.sprite.position.set(
          Math.cos(c.ang) * c.dist,
          c.baseY + Math.sin(this.elapsed * 0.28 + c.ang) * 0.55,
          Math.sin(c.ang) * c.dist
        );
      }
    }

    // 6. Update 3-Layer Directional Overhead Lamp Glare & Eye Adaptation (with ball-lamp overlap check!)
    this._updateCameraGlare(camera, dt, ballPos);
  }

  _updateGroundAccumulation(dt, landedSnowflakes = 0) {
    const isOutdoor = this.venueMeta.category === 'outdoor';
    const rainActive = isOutdoor && this.weather === 'rain';
    const snowActive = isOutdoor && this.weather === 'snow';

    // Accumulate smoothly 0 -> 1 over ~20s (snow accumulation boosted directly by flakes touching y <= 0.02!);
    // evaporate/melt back to 0 over ~13s when weather clears!
    const accumRate = 1 / 20.0;
    const clearRate = 1 / 13.0;
    this.rainAccumulation = THREE.MathUtils.clamp(
      this.rainAccumulation + (rainActive ? accumRate : -clearRate) * dt,
      0,
      1
    );
    const snowDelta = snowActive
      ? accumRate * 0.55 * dt + landedSnowflakes * 0.0009
      : -clearRate * dt;
    this.snowAccumulation = THREE.MathUtils.clamp(this.snowAccumulation + snowDelta, 0, 1);
    this.groundAccumulation = Math.max(this.rainAccumulation, this.snowAccumulation);

    const rAcc = this.rainAccumulation;
    const sAcc = this.snowAccumulation;
    const snowWhite = new THREE.Color(0xf4f8ff);
    const wetDark = new THREE.Color();

    // Update every exposed ground material's color, roughness, metalness & cel specular sheen!
    // (Skip court surfaces directly sheltered underneath the Under-Bridge concrete viaduct!)
    for (const g of this._baseGroundMats) {
      if (g.mat.userData?.shelteredUnderBridge) continue;
      wetDark.copy(g.baseColor).multiplyScalar(0.66);
      g.mat.color.copy(g.baseColor);
      if (rAcc > 0.001) {
        g.mat.color.lerp(wetDark, rAcc * 0.82);
      }
      if (sAcc > 0.001) {
        // Gradually frost ground toward pure snow-white #f4f8ff while keeping court lines subtly readable!
        g.mat.color.lerp(snowWhite, sAcc * 0.80);
      }

      if (typeof g.mat.roughness === 'number') {
        const wetRough = THREE.MathUtils.lerp(0.85, 0.15, rAcc);
        g.mat.roughness = THREE.MathUtils.lerp(wetRough, 0.92, sAcc);
      }
      if (typeof g.mat.metalness === 'number') {
        g.mat.metalness = THREE.MathUtils.lerp(rAcc * 0.22, 0.0, sAcc);
      }
      if (g.celUniforms) {
        const wetSpec = THREE.MathUtils.lerp(g.baseSpecStrength, 0.58, rAcc);
        const wetThresh = THREE.MathUtils.lerp(g.baseSpecThreshold, 0.64, rAcc);
        g.celUniforms.uSpecStrength.value = THREE.MathUtils.lerp(wetSpec, 0.04, sAcc);
        g.celUniforms.uSpecThreshold.value = THREE.MathUtils.lerp(wetThresh, 0.96, sAcc);
      }
    }

    // Wet specular reflective overlay sheet (hidden directly under bridge viaduct so bridge shadow stays dry!)
    const isBridgeSheltered = Boolean(this.venueMeta.bridgeShelterHalfWidth);
    if (this._wetOverlayMesh) {
      this._wetOverlayMesh.visible = isOutdoor && !isBridgeSheltered && rAcc > 0.01;
      if (this._wetOverlayMesh.visible) {
        const wm = this._wetOverlayMesh.material;
        wm.roughness = THREE.MathUtils.lerp(0.85, 0.15, rAcc);
        wm.metalness = rAcc * 0.30;
        wm.opacity = rAcc * 0.30;
      }
    }

    // Matte powdery snow blanket overlay (hidden directly under bridge viaduct so bridge shelter stays dry!)
    if (this._snowOverlayOuter) {
      this._snowOverlayOuter.visible = isOutdoor && !isBridgeSheltered && sAcc > 0.01;
      if (this._snowOverlayOuter.visible) {
        const sm = this._snowOverlayOuter.material;
        sm.roughness = 0.92;
        sm.opacity = sAcc * 0.62;
      }
    }
  }
}
