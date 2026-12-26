import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createAnimePalmTree,
  createCrowdController,
  createSharedScoreboardCanvas,
  createSkyShaderDome,
  createWindIndicator,
  fbm2D,
  ridgedFbm2D,
} from './VenueCommon.js';

/**
 * Venue #6: SunsetBeachCourt (⑥ 夕陽海灘球場 — 室外場・落日天空盒重製優化)
 * - Replaced hard flat circle sun with smooth atmospheric Rayleigh/Mie Sky Shader + soft lens-flare glow sun!
 * - Animated shimmering ocean surface & layered beach foam waves
 * - Golden cel-shaded sand court, palm trees, umbrellas, 3D wind ribbons & beach crowd!
 */

function createSandTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f4c26c';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = 'rgba(217, 130, 38, 0.15)';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(128, y + 6, 256, y);
    ctx.lineTo(256, y + 4);
    ctx.lineTo(0, y + 4);
    ctx.fill();
  }
  for (let i = 0; i < 450; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 245, 210, 0.24)' : 'rgba(180, 95, 20, 0.14)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 12);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Organic Curved Beach Shoreline X & Sloping Wet-Sand Seabed Y Helpers
 * (Shared identically by the beach mesh, ocean shader, 3D foam rollers & spray particles!)
 */
function getBeachShoreX(z) {
  return -14.2 + Math.sin(z * 0.055) * 1.25 + Math.cos(z * 0.115) * 0.45;
}

function getBeachSeabedY(wx, wz) {
  const distSeaward = getBeachShoreX(wz) - wx;
  if (distSeaward <= -2.8) return -0.015;
  const t = THREE.MathUtils.clamp((distSeaward + 2.8) / 13.0, 0, 1);
  return -0.015 - Math.pow(t, 1.22) * 1.25;
}

/**
 * Rustic Woven Thatched-Straw Beach Umbrella Texture (256x256, matching photo's palm-thatch parasols!)
 */
function createThatchParasolTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#8b7355';
  ctx.fillRect(0, 0, 256, 256);

  const strawCols = ['#6b553b', '#826a4b', '#9c8360', '#b39a74', '#59452e', '#c7b18c'];
  // Layered vertical shaggy straw fibers radiating down from cone apex -> fringed eaves
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const len = 10 + Math.random() * 28;
    ctx.strokeStyle = strawCols[i % strawCols.length];
    ctx.lineWidth = 1.2 + Math.random() * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 4, y + len);
    ctx.stroke();
  }
  // Subtle horizontal thatched layering bands
  for (let y = 40; y < 256; y += 52) {
    ctx.fillStyle = 'rgba(42, 30, 18, 0.26)';
    ctx.fillRect(0, y, 256, 6);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SunsetBeachCourt {
  constructor(scene) {
    this.id = 'sunset_beach';
    this.displayName = '夕陽海灘球場';
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.elapsed = 0;
    this.wavePhase = 0;
    this.palmCrowns = [];
    this.oceanMesh = null;
    this.oceanUniforms = null;

    this._buildSunsetSkyAndLighting();
    this._buildSandAndOcean();
    this._buildCoastalBayMountains();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0xfacc15, padColor: 0x0ea5e9, tapeColor: 0xfacc15 });
    this.windIndicator = createWindIndicator(this.group, 6.2, -3.5);
    this._buildBeachProps();
    this._buildScoreboard();
    this._buildBeachCrowd();
  }

  _buildSunsetSkyAndLighting() {
    this.scene.background = new THREE.Color(0x3b1d5a);
    this.scene.fog = new THREE.Fog(0xb4532a, 58, 178);

    // Smooth Atmospheric Scattering Sky Shader + Feathered Lens-Flare Sunset Horizon Disc!
    const sunDir = new THREE.Vector3(-0.42, 0.155, -0.89).normalize();
    const skyDome = createSkyShaderDome({
      radius: 165,
      zenithColor: 0x1e2559,
      midColor: 0xc2415c,
      horizonColor: 0xfdba74,
      sunColor: 0xfff8d6,
      sunGlowColor: 0xf97316,
      sunDirection: sunDir,
      sunSize: 0.036,
      sunGlowPower: 6.5,
      sunIntensity: 1.05,
      showSun: true,
    });
    this.skyDomeMesh = skyDome.mesh;
    this.skyUniforms = skyDome.uniforms;
    this.skyFlareSprite = skyDome.flareSprite;
    this.group.add(skyDome.mesh);

    const hemi = new THREE.HemisphereLight(0xfde68a, 0x4c1d95, 0.96);
    this.group.add(hemi);

    const sunLight = new THREE.DirectionalLight(0xffbe76, 2.2);
    sunLight.position.set(-20, 12, -24);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 54;
    sunLight.shadow.camera.left = -15;
    sunLight.shadow.camera.right = 15;
    sunLight.shadow.camera.top = 15;
    sunLight.shadow.camera.bottom = -15;
    sunLight.shadow.bias = -0.0005;
    this.group.add(sunLight);
  }

  _buildSandAndOcean() {
    const sandTex = createSandTexture();
    const sandMat = createCelMaterial({
      map: sandTex,
      bands: 3,
      shadowTint: 0x6b3a5b,
      highlightBoost: 1.15,
      rimStrength: 0.0,
      specStrength: 0.06,
    });

    // Sculpted sandy beach & gently sloping underwater seabed (x = -26 .. +46)
    // so incoming ocean waves truly surge up & recede across a real sloped shoreline!
    const beachW = 74;
    const beachL = 148;
    const beachGeo = new THREE.PlaneGeometry(beachW, beachL, 64, 48);
    beachGeo.rotateX(-Math.PI / 2);
    const bPos = beachGeo.attributes.position;
    const bCols = new Float32Array(bPos.count * 3);
    const colDrySand = new THREE.Color(0xffffff);
    const colWetSand = new THREE.Color(0xa67c52);
    const tmpC = new THREE.Color();

    for (let i = 0; i < bPos.count; i++) {
      const lx = bPos.getX(i);
      const lz = bPos.getZ(i);
      const wx = lx + 11.0; // World X spans -26 .. +48
      const shoreX = getBeachShoreX(lz);
      const distSeaward = shoreX - wx; // > 0 means seaward of dry shoreline
      const y = getBeachSeabedY(wx, lz);
      bPos.setY(i, y);

      // Subtle darkened wet-sand swash zone where waves repeatedly surge up & retreat!
      const wetMix = THREE.MathUtils.smoothstep(distSeaward, -3.4, 0.5);
      tmpC.copy(colDrySand).lerp(colWetSand, wetMix * 0.58);
      bCols[i * 3] = tmpC.r;
      bCols[i * 3 + 1] = tmpC.g;
      bCols[i * 3 + 2] = tmpC.b;
    }
    beachGeo.setAttribute('color', new THREE.BufferAttribute(bCols, 3));
    beachGeo.computeVertexNormals();

    const slopedBeachMat = new THREE.MeshStandardMaterial({
      map: sandTex,
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.03,
    });
    const beach = new THREE.Mesh(beachGeo, slopedBeachMat);
    beach.position.set(11.0, 0, 0);
    beach.receiveShadow = true;
    this.group.add(beach);

    const innerSand = new THREE.Mesh(
      new THREE.PlaneGeometry(COURT.WIDTH, COURT.LENGTH),
      createCelMaterial({ map: sandTex, color: 0xffd58a, bands: 3, shadowTint: 0x6b3a5b })
    );
    innerSand.rotation.x = -Math.PI / 2;
    innerSand.position.y = -0.004;
    innerSand.receiveShadow = true;
    this.group.add(innerSand);

    addStandardCourtLines(this.group, 0xfffbeb, 0.085, 0.006);

    // === Pure Single-Mesh Ocean Shader Gradient (160 x 144, ZERO Points/Sprite particles, ZERO square artifacts!) ===
    // Smoothly transitions: Deep Ocean (#0284c7) -> Translucent Turquoise Shallow (#38bdf8) -> Soft Feathered White Foam (#ffffff)
    // with 3 rolling directional wave layers marching shoreward, surging up the beach, and receding cleanly!
    this.oceanUniforms = {
      uTime: { value: 0 },
      uWaveAmp: { value: 0.72 },
      uWaveSpeed: { value: 0.88 },
      uDeepColor: { value: new THREE.Color(0x0284c7) },
      uMidColor: { value: new THREE.Color(0x0ea5e9) },
      uShallowColor: { value: new THREE.Color(0x38bdf8) },
      uSkyReflectColor: { value: new THREE.Color(0xfdba74) },
      uLightColor: { value: new THREE.Color(0xffe9a8) },
      uLightDir: { value: new THREE.Vector3(-0.48, 0.22, -0.85).normalize() },
      uFoamColor: { value: new THREE.Color(0xffffff) },
    };

    const oceanMat = new THREE.ShaderMaterial({
      uniforms: this.oceanUniforms,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide,
      vertexShader: `
        uniform float uTime;
        uniform float uWaveAmp;
        uniform float uWaveSpeed;

        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vWaterDepth;
        varying float vWaveHeight;
        varying float vBreakerBand;
        varying float vDistToShore;

        float getShoreX(float z) {
          return -14.2 + sin(z * 0.055) * 1.25 + cos(z * 0.115) * 0.45;
        }

        float getSeabedY(float wx, float wz) {
          float distSeaward = getShoreX(wz) - wx;
          if (distSeaward <= -2.8) return -0.015;
          float t = clamp((distSeaward + 2.8) / 13.0, 0.0, 1.0);
          return -0.015 - pow(t, 1.22) * 1.25;
        }

        vec4 evalLayeredSurf(float wx, float wz) {
          float shoreX = getShoreX(wz);
          float dShore = shoreX - wx; // Decreases as waves roll shoreward (+X)
          float t = uTime * uWaveSpeed;

          // 3 distinct rolling wave trains marching steadily shoreward!
          float kMain = 0.56;
          float zSkew = 0.032;
          float phMain = dShore * kMain + wz * zSkew + t * 1.15;
          float sMain = sin(phMain);
          float cMain = cos(phMain);
          float sharpCrest = pow(0.5 + 0.5 * sMain, 2.3);
          float breakerBoost = 1.0 + exp(-pow((dShore - 11.5) / 6.0, 2.0)) * 1.15;
          float offshoreFade = smoothstep(-2.4, 3.8, dShore);

          float aMain = 0.23 * uWaveAmp * breakerBoost * offshoreFade;
          float h1 = sMain * aMain * 0.55 + sharpCrest * aMain * 0.85;

          float k2 = 0.31;
          float ph2 = dShore * k2 - wz * 0.055 + t * 0.78 + 1.1;
          float a2 = 0.15 * uWaveAmp * smoothstep(2.0, 14.0, dShore);
          float h2 = sin(ph2) * a2;

          float k3 = 1.18;
          float ph3 = dShore * k3 + wz * 0.16 + t * 2.4 + 2.3;
          float a3 = 0.04 * uWaveAmp * smoothstep(-1.5, 4.0, dShore);
          float h3 = sin(ph3) * a3;

          // Smooth tidal surge & backwash sliding water cleanly up onto & back off the wet sand!
          float swashLift = sin(dShore * 0.28 + t * 1.15) * 0.14 * (0.7 + 0.3 * uWaveAmp) * smoothstep(10.0, -2.5, dShore);
          float height = -0.17 + swashLift + h1 + h2 + h3;

          float dMain = (cMain * 0.55 + 2.3 * pow(0.5 + 0.5 * sMain, 1.3) * 0.5 * cMain * 0.85) * aMain;
          float dHdx = -(dMain * kMain + cos(ph2) * a2 * k2 + cos(ph3) * a3 * k3);
          float dShoreDz = 1.25 * 0.055 * cos(wz * 0.055) - 0.45 * 0.115 * sin(wz * 0.115);
          float dHdz = dMain * (kMain * dShoreDz + zSkew) + cos(ph2) * a2 * (k2 * dShoreDz - 0.055);

          float crestMask = sharpCrest * smoothstep(1.2, 8.5, dShore) * (1.0 - smoothstep(18.0, 32.0, dShore));
          return vec4(height, dHdx, dHdz, crestMask);
        }

        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vec4 w = evalLayeredSurf(wp.x, wp.z);
          wp.y = w.x;

          float bedY = getSeabedY(wp.x, wp.z);
          vWaterDepth = wp.y - bedY;
          vDistToShore = getShoreX(wp.z) - wp.x;
          vBreakerBand = w.w;
          vWaveHeight = clamp((wp.y + 0.17) / max(0.18, 0.40 * uWaveAmp), -1.0, 1.4);

          vNormal = normalize(vec3(-w.y, 1.0, -w.z));
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uWaveAmp;
        uniform float uWaveSpeed;
        uniform vec3 uDeepColor;
        uniform vec3 uMidColor;
        uniform vec3 uShallowColor;
        uniform vec3 uSkyReflectColor;
        uniform vec3 uLightColor;
        uniform vec3 uLightDir;
        uniform vec3 uFoamColor;

        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vWaterDepth;
        varying float vWaveHeight;
        varying float vBreakerBand;
        varying float vDistToShore;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        float foamFbm(vec2 p) {
          return vnoise(p) * 0.55 + vnoise(p * 2.15 + 3.7) * 0.30 + vnoise(p * 4.4 - 1.9) * 0.15;
        }

        void main() {
          if (vWaterDepth < -0.01) discard;

          vec3 N = normalize(vNormal);
          float t = uTime * uWaveSpeed;
          vec2 rUv = vWorldPos.xz * 0.65 + vec2(-t * 0.85, t * 0.22);
          float r1 = vnoise(rUv * 1.45) - 0.5;
          float r2 = vnoise(rUv * 2.75 - vec2(t * 0.6, -t * 0.35)) - 0.5;
          N = normalize(N + vec3(r1 * 0.10, 0.0, r2 * 0.10));

          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uLightDir);

          // 1. Pure Smooth Depth Gradient: Shallow Translucent Cyan (#38bdf8) -> Clear Sea Blue (#0284c7)!
          float shallowMix = smoothstep(0.05, 0.85, vWaterDepth);
          float deepMix = smoothstep(10.0, 36.0, vDistToShore);
          vec3 waterCol = mix(uShallowColor, uMidColor, shallowMix);
          waterCol = mix(waterCol, uDeepColor, deepMix);

          // Glowing turquoise crest translucency
          float glow = clamp(vBreakerBand * 1.15 + max(0.0, vWaveHeight) * 0.32, 0.0, 1.0);
          waterCol = mix(waterCol, uShallowColor * 1.16, glow * 0.38);

          // 2. Fresnel Sky Reflection + Sun / Moon Specular Wave Glitter
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
          waterCol = mix(waterCol, uSkyReflectColor, clamp(fresnel * 0.52, 0.0, 0.60));
          vec3 H = normalize(L + V);
          waterCol += uLightColor * (pow(max(dot(N, H), 0.0), 38.0) * 0.38 + pow(max(dot(N, H), 0.0), 200.0) * 1.25);

          // 3. Pure Smooth Shader-Gradient Shoreline & Wave-Crest White Foam (#ffffff, ZERO particles, ZERO squares!):
          float fNoise = foamFbm(vec2(vWorldPos.x * 0.85 - t * 0.55, vWorldPos.z * 0.58 + sin(t * 0.32) * 0.45));
          // Layered advancing & receding shoreline swash wave bands directly on the ocean surface!
          float swashWave1 = smoothstep(0.55, 0.96, sin(vDistToShore * 0.56 + vWorldPos.z * 0.032 + t * 1.15) * 0.5 + 0.5);
          float surfLayerFoam = swashWave1 * (1.0 - smoothstep(1.5, 18.0, vDistToShore)) * smoothstep(0.28, 0.66, fNoise + swashWave1 * 0.35);

          // Leading shoreline boundary foam ribbon hugging waterDepth -> 0 and fading smoothly into the sand!
          float shoreLineBand = (1.0 - smoothstep(0.02, 0.30 + fNoise * 0.14, vWaterDepth)) * smoothstep(0.0, 0.055, vWaterDepth);
          float shoreFoam = shoreLineBand * smoothstep(0.25, 0.65, fNoise + 0.25);

          // Breaking wave-crest white foam along taller rolling wave peaks
          float crestFoam = smoothstep(0.45, 0.90, vBreakerBand) * smoothstep(0.32, 0.68, fNoise + vBreakerBand * 0.30);

          float totalFoam = clamp(max(shoreFoam * 0.96, max(surfLayerFoam * 0.82, crestFoam * 0.90)), 0.0, 1.0);
          vec3 finalCol = mix(waterCol, uFoamColor, totalFoam);

          // Ultra-smooth feathered alpha strictly fading to 0.0 right at the sand intersection (ZERO hard line or jagged edge!)
          float edgeFade = smoothstep(0.0, 0.14, vWaterDepth);
          float alpha = clamp(edgeFade * mix(0.68, 0.98, smoothstep(0.04, 0.52, vWaterDepth)) + totalFoam * edgeFade * 0.25, 0.0, 0.99);

          gl_FragColor = vec4(finalCol, alpha);
        }
      `,
    });

    const oceanGeo = new THREE.PlaneGeometry(116, 152, 160, 144);
    oceanGeo.rotateX(-Math.PI / 2);
    this.oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    this.oceanMesh.position.set(-70.5, 0, -6);
    this.oceanMesh.renderOrder = 3;
    this.group.add(this.oceanMesh);
  }

  /**
   * SINGLE CONTINUOUS Horseshoe Coastal Mountain Range & Rocky Headlands (參考港灣環山實景照片重製, ZERO Z-fighting!):
   * - Wraps 245° around the beach cove:
   *   * Far-north coastal rocky headland promontory jutting into the turquoise sea (-Z, -X)
   *   * Iconic sharp coastal pyramidal peak rising majestically behind the bay (-Z, +X, echoing Sharp Peak in photo!)
   *   * Lush green terraced mountain wall rising behind the coconut palm grove on the right (+X)
   *   * Near-south grassy coastal cape curving gracefully toward the water (+Z, -X)
   *   * Leaves the open western ocean horizon (-X) completely clear!
   */
  _buildCoastalBayMountains() {
    const radialSegs = 64;
    const angularSegs = 180;
    const rMin = 34;
    const rMax = 136;

    // Sweep 248° around the landward/north/south bay (from -126° [NW sea headland] through 0° [East/+X] to +122° [SW headland])
    // Leaving the open West (-X, ±180°) wide open to the ocean horizon!
    const angStart = -Math.PI * 0.72; // ~ -130 deg (NW headland jutting out into ocean!)
    const angEnd = Math.PI * 0.68;    // ~ +122 deg (SW coastal promontory!)

    const vertCount = (radialSegs + 1) * (angularSegs + 1);
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const uCoords = new Float32Array(vertCount);
    const ridgeMeta = new Float32Array(vertCount);
    const headlandMeta = new Float32Array(vertCount);
    const indices = [];

    let ptr = 0;
    for (let ir = 0; ir <= radialSegs; ir++) {
      const u = ir / radialSegs; // 0 (inner bay foothills / headlands) -> 1 (outer tall coastal peaks)
      const r = THREE.MathUtils.lerp(rMin, rMax, u);

      // Front hugging headland ridge (u ~ 0.16..0.38) + soaring main coastal massif (u ~ 0.45..0.92)
      const headlandEnv = Math.exp(-Math.pow((u - 0.18) / 0.13, 2));
      const mainRangeEnv = Math.exp(-Math.pow((u - 0.56) / 0.25, 2));
      const outerRangeEnv = Math.exp(-Math.pow((u - 0.86) / 0.16, 2));
      const radialStartFade = THREE.MathUtils.smoothstep(u, 0.01, 0.12);

      for (let ia = 0; ia <= angularSegs; ia++) {
        const v = ia / angularSegs; // 0 (NW cape tip) -> 0.5 (East/+X behind palms) -> 1 (SW cape tip)
        const ang = THREE.MathUtils.lerp(angStart, angEnd, v);
        // Smooth taper down into the ocean at both NW and SW headland tips (v near 0 and v near 1)!
        const capeFade = THREE.MathUtils.smoothstep(v, 0.0, 0.08) * THREE.MathUtils.smoothstep(1.0 - v, 0.0, 0.08);
        // Inner rocky headlands jut slightly closer to the bay at the two ends (v ~ 0.08..0.24 & v ~ 0.78..0.92)!
        const northCapeJut = Math.exp(-Math.pow((v - 0.12) / 0.09, 2));
        const southCapeJut = Math.exp(-Math.pow((v - 0.88) / 0.09, 2));
        const rAdj = r - (northCapeJut + southCapeJut) * 8.5 * (1.0 - u);

        const x = Math.cos(ang) * rAdj;
        const z = Math.sin(ang) * rAdj;
        const wx = x * 0.024;
        const wz = z * 0.024;

        const macroRidge = ridgedFbm2D(wx * 1.15 + 3.4, wz * 1.15 - 2.1, 5);
        const spurRibs = ridgedFbm2D(wx * 2.6 - 5.2, wz * 2.6 + 4.3, 4);
        const fineCrags = ridgedFbm2D(wx * 5.5 + 1.2, wz * 5.5 - 3.7, 3);
        const softRoll = fbm2D(wx * 1.6 + 6.0, wz * 1.6 + 1.5, 4);

        // Hand-composed coastal bay peaks matching the uploaded Tai Long Wan / Sharp Peak reference photo:
        // 1. Iconic Sharp Pyramidal Coastal Peak framing the northern cove horizon (v ~ 0.24 -> NNE)
        const sharpPeak = Math.exp(-Math.pow((v - 0.24) / 0.075, 2)) * 28.0;
        // 2. Twin lush backing ridges sweeping behind the beach & palm grove (v ~ 0.42 & v ~ 0.62 -> East/+X)
        const eastRidgeA = Math.exp(-Math.pow((v - 0.42) / 0.13, 2)) * 24.5;
        const eastRidgeB = Math.exp(-Math.pow((v - 0.62) / 0.14, 2)) * 22.0;
        // 3. Embracing foreground green hillsides on north & south headlands!
        const capeHills = (northCapeJut * 11.5 + southCapeJut * 13.5) * headlandEnv;
        // Keep the very outer ocean-side tip low so the headland dips naturally into the blue bay!
        const landwardScale = THREE.MathUtils.smoothstep(v, 0.10, 0.28) * THREE.MathUtils.smoothstep(1.0 - v, 0.08, 0.24);

        const frontFoothills = headlandEnv * (4.5 + softRoll * 5.2 + spurRibs * 2.2) * (0.4 + 0.6 * landwardScale);
        const mainPeaks =
          mainRangeEnv *
          landwardScale *
          (7.5 + sharpPeak + eastRidgeA + eastRidgeB + macroRidge * 15.0 + spurRibs * 5.5 + fineCrags * 1.6);
        const farBackRange =
          outerRangeEnv *
          landwardScale *
          (12.0 + sharpPeak * 0.7 + macroRidge * 18.0 + spurRibs * 6.5);

        const y = -1.8 + Math.max(0, capeHills + frontFoothills + mainPeaks + farBackRange) * radialStartFade * capeFade;

        positions[ptr * 3] = x;
        positions[ptr * 3 + 1] = y;
        positions[ptr * 3 + 2] = z;
        uvs[ptr * 2] = v * 4.0;
        uvs[ptr * 2 + 1] = u * 1.5;
        uCoords[ptr] = u;
        ridgeMeta[ptr] = macroRidge * 0.65 + spurRibs * 0.35;
        headlandMeta[ptr] = Math.min(1, northCapeJut + southCapeJut);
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

    // Photo-Faithful Subtropical Coastal Mountain Biome Coloring:
    // Deep lush coastal emerald vegetation + warm weathered tan coastal granite cliffs/headlands + hazy teal-blue far peaks!
    const normAttr = geo.attributes.normal;
    const colors = new Float32Array(vertCount * 3);
    const colCoastRock = new THREE.Color(0x9a8265);   // Warm tan/ochre coastal boulders & rocky sea headland shore
    const colCliffSlate = new THREE.Color(0x635b52);  // Steep exposed coastal rock faces
    const colForestDeep = new THREE.Color(0x1b4220);  // Dense dark subtropical hillside woodland
    const colForestMid = new THREE.Color(0x2e6428);   // Sunlit lush coastal green slopes
    const colSlopeLight = new THREE.Color(0x4d8234);  // Warm sunlit grassy coastal ridge flanks
    const colHazyPeak = new THREE.Color(0x3a5f6c);    // Atmospheric blue-green distant sharp coastal peaks!
    const nVec = new THREE.Vector3();
    const sunDir = new THREE.Vector3(-0.45, 0.55, -0.70).normalize();
    const tmp = new THREE.Color();

    for (let i = 0; i < vertCount; i++) {
      const x = positions[i * 3];
      const y = positions[i * 3 + 1];
      const z = positions[i * 3 + 2];
      const u = uCoords[i];
      nVec.fromBufferAttribute(normAttr, i).normalize();

      const ny = Math.abs(nVec.y);
      const sunFace = THREE.MathUtils.clamp(nVec.dot(sunDir) * 0.5 + 0.5, 0, 1);
      const mottle = fbm2D(x * 0.09 + 1.4, z * 0.09 - 2.6, 3);
      const rVal = ridgeMeta[i];
      const isHeadland = headlandMeta[i];

      // 1. Lush tropical coastal hillside vegetation
      if (y < 2.2) {
        // Wave-washed rocky shore & boulders right at the base of the coastal headlands!
        const rockMix = THREE.MathUtils.clamp((2.2 - y) / 2.6, 0, 1) * (0.45 + isHeadland * 0.55);
        tmp.copy(colForestDeep).lerp(colCoastRock, rockMix);
      } else if (y < 14.0) {
        tmp.copy(colForestDeep).lerp(colForestMid, THREE.MathUtils.clamp((y - 2.2) / 11.8, 0, 1));
      } else {
        tmp.copy(colForestMid).lerp(colSlopeLight, THREE.MathUtils.clamp((y - 14.0) / 14.0, 0, 1));
      }

      if (mottle > 0.52) {
        tmp.lerp(colSlopeLight, (mottle - 0.52) * 0.7 * sunFace);
      }

      // 2. Expose weathered coastal granite rock & tan boulders on steep cliff faces (like left slope in photo!)
      const steepness = THREE.MathUtils.smoothstep(0.84 - ny, 0.0, 0.25);
      if (steepness > 0.01) {
        const rockCol = y < 10 ? colCoastRock : colCliffSlate;
        tmp.lerp(rockCol, Math.min(0.88, steepness * 1.05));
      }

      // 3. Distant outer sharp coastal peaks blend smoothly into serene blue-green sea-air haze!
      const farMix = THREE.MathUtils.smoothstep(u, 0.52, 0.90);
      if (farMix > 0.01) {
        tmp.lerp(colHazyPeak, farMix * 0.72);
      }

      const ao = THREE.MathUtils.clamp(0.84 + rVal * 0.22, 0.72, 1.10);
      colors[i * 3] = Math.min(1, tmp.r * ao);
      colors[i * 3 + 1] = Math.min(1, tmp.g * ao);
      colors[i * 3 + 2] = Math.min(1, tmp.b * ao);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    // Procedural organic hillside foliage & coastal rock micro-detail texture
    const cCanvas = document.createElement('canvas');
    cCanvas.width = 256;
    cCanvas.height = 256;
    const cCtx = cCanvas.getContext('2d');
    cCtx.fillStyle = '#dcdcdc';
    cCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3600; i++) {
      const sh = 158 + Math.floor(Math.random() * 94);
      cCtx.fillStyle = `rgb(${sh},${sh},${sh})`;
      cCtx.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 2 + Math.random() * 4);
    }
    const detailTex = new THREE.CanvasTexture(cCanvas);
    detailTex.wrapS = THREE.RepeatWrapping;
    detailTex.wrapT = THREE.RepeatWrapping;
    detailTex.repeat.set(20, 8);
    detailTex.colorSpace = THREE.SRGBColorSpace;

    const mtnMat = new THREE.MeshStandardMaterial({
      map: detailTex,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.0,
      flatShading: false,
      side: THREE.FrontSide,
    });
    this.group.add(new THREE.Mesh(geo, mtnMat));
  }

  _buildBeachProps() {
    // 1. Randomly Distributed Tropical Coconut Palm Trees (densely clustered on the opposite side of the ocean [+X]
    //    behind the scoreboard & spectators, plus light organic scatter on far/near ends — keeping the [-X] ocean wide open!)
    const placedTrees = [];
    const canPlaceTree = (tx, tz, minDist = 3.8) => {
      for (const p of placedTrees) {
        if (Math.hypot(tx - p.x, tz - p.z) < minDist) return false;
      }
      return true;
    };

    const spawnPalm = (tx, tz, minH, maxH) => {
      const ph = minH + Math.random() * (maxH - minH);
      const { tree, crown } = createAnimePalmTree(ph, 0x8a7560, 0xffffff);
      tree.position.set(tx, 0, tz);
      tree.rotation.y = Math.random() * Math.PI * 2;
      this.group.add(tree);
      this.palmCrowns.push({ crown, phase: Math.random() * Math.PI * 2 });
      placedTrees.push({ x: tx, z: tz });
    };

    // Opposite side of the ocean (+X): lush randomly scattered tropical coconut palm grove (20 trees!)
    let attempts = 0;
    let rightCount = 0;
    while (rightCount < 20 && attempts < 240) {
      attempts++;
      const tx = 11.8 + Math.pow(Math.random(), 0.78) * 23.0; // x in [11.8, 34.8]
      const tz = -26.0 + Math.random() * 52.0; // z in [-26, +26]
      if (canPlaceTree(tx, tz, 3.6)) {
        spawnPalm(tx, tz, 7.2, 12.2);
        rightCount++;
      }
    }

    // Light organic coastal palms randomly framing the far north (-Z) and near south (+Z) beach flanks (7 trees)
    attempts = 0;
    let flankCount = 0;
    while (flankCount < 7 && attempts < 120) {
      attempts++;
      const isFar = flankCount < 4;
      const tx = -9.5 + Math.random() * 21.5; // Stay clear of ocean water on the left!
      const tz = isFar ? -15.5 - Math.random() * 9.5 : 15.8 + Math.random() * 8.5;
      if (canPlaceTree(tx, tz, 4.4)) {
        spawnPalm(tx, tz, 7.0, 10.6);
        flankCount++;
      }
    }

    // 2. Rustic Thatched-Straw Beach Shade Umbrellas (茅草遮陽傘) + Wooden Beach Loungers
    //    Positioned cleanly along the Scoreboard / Right Spectator Side (+X) shading the beach crowd!
    const thatchMat = new THREE.MeshStandardMaterial({
      map: createThatchParasolTexture(),
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const poleMat = createCelMaterial({ color: 0x5c4028, bands: 2, shadowTint: 0x2e1e10 });
    const loungerWoodMat = createCelMaterial({ color: 0x92623a, bands: 2, shadowTint: 0x4a2e18 });
    const cushionMat = createCelMaterial({ color: 0xfef3c7, bands: 2, shadowTint: 0xb8a378 });

    const buildThatchedUmbrella = (ux, uz, leanZ = 0.04) => {
      const u = new THREE.Group();
      u.position.set(ux, 0, uz);

      // Slightly rustic tilted wooden umbrella post
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.072, 2.85, 8), poleMat);
      pole.position.y = 1.42;
      pole.rotation.z = leanZ;
      pole.castShadow = true;

      // Two-tier layered shaggy conical thatch canopy + pointed top finial (exact match to photo!)
      const lowerCanopy = new THREE.Mesh(new THREE.ConeGeometry(2.15, 0.92, 16, 1, true), thatchMat);
      lowerCanopy.position.set(-leanZ * 2.5, 2.58, 0);
      lowerCanopy.castShadow = true;

      const upperCanopy = new THREE.Mesh(new THREE.ConeGeometry(1.52, 0.72, 14, 1, true), thatchMat);
      upperCanopy.position.set(-leanZ * 2.6, 2.94, 0);
      upperCanopy.castShadow = true;

      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.36, 8), poleMat);
      finial.position.set(-leanZ * 2.6, 3.38, 0);

      u.add(pole, lowerCanopy, upperCanopy, finial);

      // Pair of cozy wooden beach loungers tucked in the shade underneath facing the court (-X)!
      [-0.68, 0.68].forEach((lz) => {
        const chair = new THREE.Group();
        chair.position.set(0.35, 0, lz);
        chair.rotation.y = -Math.PI / 2 + (Math.random() - 0.5) * 0.16;
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.10, 1.35), loungerWoodMat);
        base.position.y = 0.34;
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 1.25), cushionMat);
        pad.position.y = 0.41;
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.68, 0.08), loungerWoodMat);
        back.position.set(0, 0.66, -0.56);
        back.rotation.x = -0.38;
        chair.add(base, pad, back);
        u.add(chair);
      });

      this.group.add(u);
    };

    // Row of 6 thatched shade umbrellas right along the Scoreboard & right spectator sideline (+X)!
    [
      [9.4, -9.2, 0.05],
      [9.9, -5.2, -0.04],
      [10.2, -1.0, 0.03], // Directly behind the wooden scoreboard at x=7.4, z=-0.5!
      [9.8, 3.2, -0.05],
      [9.5, 7.2, 0.04],
      [10.0, 11.0, -0.03],
    ].forEach(([ux, uz, lz]) => buildThatchedUmbrella(ux, uz, lz));
  }

  _buildScoreboard() {
    this.sb = createSharedScoreboardCanvas();
    const woodMat = createCelMaterial({ color: 0x78350f, bands: 2 });
    const board = new THREE.Group();
    board.position.set(7.4, 2.2, -0.5);
    board.rotation.y = -Math.PI / 2;

    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.25, 0.22), woodMat);
    addInvertedHullOutline(frame, { color: 0x090d16, thickness: 0.02, distanceScale: 0 });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.35, 1.05), new THREE.MeshBasicMaterial({ map: this.sb.tex }));
    screen.position.z = 0.12;
    [-1.4, 1.4].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.2, 8), woodMat);
      leg.position.set(lx, -1.1, 0);
      board.add(leg);
    });
    board.add(frame, screen);
    this.group.add(board);

    this.updateScoreboard3D(0, 0, 'SUNSET BEACH 3v3', 0, 0);
  }

  _buildBeachCrowd() {
    this.crowd = createCrowdController(this.group, [0xf43f5e, 0x0ea5e9, 0xf59e0b, 0x10b981, 0xf8fafc, 0xfacc15], 0xfef08a);
    // Right beach sideline: 3 organic rows (Row 1 dense seated on the warm sand -> Row 2-3 standing onlookers!)
    this.crowd.spawnOrganicGallery({
      axis: 'z',
      range: [-10.0, 10.0],
      frontCoord: 7.6,
      outwardSign: 1,
      faceYaw: -Math.PI / 2,
      baseY: 0,
      rows: 3,
      rowSpacing: 1.05,
      rowDensities: [0.82, 0.56, 0.30],
      rowBaseSteps: [0.98, 1.18, 1.52],
      stickProb: 0.2,
      rowPostures: ['seated', 'standing', 'standing'],
    });
    // Left beach sideline: 2 casual organic rows (Row 1 seated on sand -> Row 2 standing)
    this.crowd.spawnOrganicGallery({
      axis: 'z',
      range: [-8.5, 9.0],
      frontCoord: -7.8,
      outwardSign: -1,
      faceYaw: Math.PI / 2,
      baseY: 0,
      rows: 2,
      rowSpacing: 1.05,
      rowDensities: [0.72, 0.42],
      rowBaseSteps: [1.08, 1.38],
      stickProb: 0.18,
      rowPostures: ['seated', 'standing'],
    });
    // Far sandy baseline: 2 organic rows (Row 1 seated -> Row 2 standing)
    this.crowd.spawnOrganicGallery({
      axis: 'x',
      range: [-6.5, 6.5],
      frontCoord: -12.4,
      outwardSign: -1,
      faceYaw: 0,
      baseY: 0,
      rows: 2,
      rowSpacing: 1.05,
      rowDensities: [0.74, 0.40],
      rowBaseSteps: [1.06, 1.38],
      stickProb: 0.22,
      rowPostures: ['seated', 'standing'],
    });
  }

  updateScoreboard3D(pScore, oScore, label = 'SUNSET BEACH 3v3', pSets = 0, oSets = 0) {
    this.sb.draw(pScore, oScore, label, pSets, oSets, '#facc15');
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

    const windSpd = env ? env.windSpeed : 0.0;
    const windNorm = THREE.MathUtils.clamp(windSpd / 5.8, 0, 1);
    const isNight = Boolean(env?.isNight);
    const isDay = env?.timeOfDay === 'day';

    if (this.oceanUniforms) {
      const u = this.oceanUniforms;
      // Smoothly couple wave height & rolling speed to Wind Speed (accumulate wavePhase so wind changes never jump!)
      const targetAmp = THREE.MathUtils.lerp(0.62, 1.65, windNorm);
      const targetSpeed = THREE.MathUtils.lerp(0.76, 1.48, windNorm);
      u.uWaveAmp.value = THREE.MathUtils.lerp(u.uWaveAmp.value, targetAmp, Math.min(1, dt * 3.0));
      u.uWaveSpeed.value = THREE.MathUtils.lerp(u.uWaveSpeed.value, targetSpeed, Math.min(1, dt * 3.0));
      this.wavePhase += dt * u.uWaveSpeed.value;
      u.uTime.value = this.wavePhase / Math.max(0.1, u.uWaveSpeed.value);

      // Dynamically sync ocean palette & specular reflection color with ☀️ 白天 / 🌇 黃昏 / 🌙 月亮!
      if (isNight) {
        u.uDeepColor.value.setHex(0x041d3b);
        u.uMidColor.value.setHex(0x0b436e);
        u.uShallowColor.value.setHex(0x22789e);
        u.uSkyReflectColor.value.setHex(0x6488ba);
        u.uLightColor.value.setHex(0xe2eefc);
        u.uLightDir.value.set(-0.36, 0.42, -0.83).normalize();
        u.uFoamColor.value.setHex(0xd6e6f7);
      } else if (isDay) {
        u.uDeepColor.value.setHex(0x0284c7);
        u.uMidColor.value.setHex(0x0ea5e9);
        u.uShallowColor.value.setHex(0x38bdf8);
        u.uSkyReflectColor.value.setHex(0x93c5fd);
        u.uLightColor.value.setHex(0xfffef0);
        u.uLightDir.value.set(-0.32, 0.72, -0.61).normalize();
        u.uFoamColor.value.setHex(0xffffff);
      } else {
        u.uDeepColor.value.setHex(0x0284c7);
        u.uMidColor.value.setHex(0x0ea5e9);
        u.uShallowColor.value.setHex(0x38bdf8);
        u.uSkyReflectColor.value.setHex(0xfdba74);
        u.uLightColor.value.setHex(0xffe9a8);
        u.uLightDir.value.set(-0.48, 0.20, -0.85).normalize();
        u.uFoamColor.value.setHex(0xffffff);
      }
    }

    const windBoost = 1 + windSpd * 0.28;
    this.palmCrowns.forEach((p) => {
      p.crown.rotation.z = Math.sin(this.elapsed * (1.8 * windBoost) + p.phase) * (0.07 * windBoost);
    });
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
