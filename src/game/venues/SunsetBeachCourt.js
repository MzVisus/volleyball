import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createAnimePalmTree,
  createCrowdController,
  createSharedScoreboardCanvas,
} from './VenueCommon.js';

/**
 * Venue #3: SunsetBeachCourt (熱血夕陽海灘球場)
 * - Anime golden-hour sunset sky dome (crimson-orange -> amber -> twilight purple) + giant glowing setting sun
 * - Shimmering ocean waves beside the court + warm golden cel-shaded sand court with crisp coral/white boundary ropes
 * - Swaying palm trees, beach umbrellas, surfboards, wooden beach referee stand & cheering beach spectators!
 */

function createSandTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f5c26b';
  ctx.fillRect(0, 0, 256, 256);

  // Warm wind-swept sand ripples & grains
  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = 'rgba(217, 130, 38, 0.16)';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(128, y + 6, 256, y);
    ctx.lineTo(256, y + 4);
    ctx.lineTo(0, y + 4);
    ctx.fill();
  }
  for (let i = 0; i < 450; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 245, 210, 0.25)' : 'rgba(180, 95, 20, 0.14)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 12);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSunsetSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#1e1b4b');   // Zenith twilight indigo
  g.addColorStop(0.35, '#581c87');  // Rich anime sunset purple
  g.addColorStop(0.58, '#e11d48');  // Vivid crimson sunset band
  g.addColorStop(0.76, '#f97316');  // Blazing golden orange horizon
  g.addColorStop(0.92, '#fde047');  // Sunlit horizon glow
  g.addColorStop(1.0, '#fb923c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SunsetBeachCourt {
  constructor(scene) {
    this.id = 'sunset_beach';
    this.displayName = '熱血夕陽海灘球場';
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.elapsed = 0;
    this.palmCrowns = [];
    this.oceanWaves = [];
    this.breezeParticles = null;

    this._buildSunsetSkyAndLighting();
    this._buildSandAndOcean();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0xfacc15, padColor: 0x0ea5e9, tapeColor: 0xfacc15 });
    this._buildBeachProps();
    this._buildScoreboard();
    this._buildBeachCrowd();
  }

  _buildSunsetSkyAndLighting() {
    this.scene.background = new THREE.Color(0x3b1d5a);
    this.scene.fog = new THREE.Fog(0x9a3412, 36, 90);

    // Anime Sunset Gradient Sky Dome
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(78, 24, 16),
      new THREE.MeshBasicMaterial({ map: createSunsetSkyTexture(), side: THREE.BackSide, fog: false })
    );
    this.group.add(sky);

    // Giant Glowing Anime Setting Sun over the Ocean!
    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(7.2, 32),
      new THREE.MeshBasicMaterial({ color: 0xfff3a0, fog: false })
    );
    sunDisc.position.set(-22, 12, -58);
    sunDisc.lookAt(0, 2, 0);
    this.group.add(sunDisc);

    const hemi = new THREE.HemisphereLight(0xfde68a, 0x4c1d95, 0.92);
    this.group.add(hemi);

    const sunLight = new THREE.DirectionalLight(0xffb36b, 2.25);
    sunLight.position.set(-16, 11, -18);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 48;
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

    // Wide Golden Sand Beach
    const beach = new THREE.Mesh(new THREE.PlaneGeometry(58, 70), sandMat);
    beach.rotation.x = -Math.PI / 2;
    beach.position.set(6, -0.015, 0);
    beach.receiveShadow = true;
    this.group.add(beach);

    // Slightly warmer tamped inner sand court rectangle + crisp neon-coral/white tape lines!
    const innerSand = new THREE.Mesh(
      new THREE.PlaneGeometry(COURT.WIDTH, COURT.LENGTH),
      createCelMaterial({ map: sandTex, color: 0xffd285, bands: 3, shadowTint: 0x6b3a5b })
    );
    innerSand.rotation.x = -Math.PI / 2;
    innerSand.position.y = -0.004;
    innerSand.receiveShadow = true;
    this.group.add(innerSand);

    addStandardCourtLines(this.group, 0xfffbeb, 0.085, 0.006);

    // Shimmering Sunset Ocean stretching out along the Left & Far Horizon!
    const oceanMat = createCelMaterial({
      color: 0x0284c7,
      bands: 2,
      shadowTint: 0x1e1b4b,
      highlightBoost: 1.25,
      rimStrength: 0.25,
      rimColor: 0xfde047,
    });
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(110, 120), oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(-48, -0.18, -28);
    this.group.add(ocean);

    // Animated stylized white anime sea-foam wave strips!
    const foamMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb, transparent: true, opacity: 0.72 });
    for (let i = 0; i < 4; i++) {
      const wave = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 58), foamMat);
      wave.rotation.x = -Math.PI / 2;
      wave.position.set(-14.5 - i * 2.2, -0.008, -6);
      this.group.add(wave);
      this.oceanWaves.push({ mesh: wave, baseX: -14.5 - i * 2.2, phase: i * 1.4 });
    }
  }

  _buildBeachProps() {
    // Swaying Tropical Palm Trees
    [
      [11.2, -10.5, 9.2],
      [12.6, -2.5, 8.4],
      [11.8, 7.5, 9.8],
      [-10.5, -15.5, 8.8],
      [6.5, -16.8, 9.4],
    ].forEach(([px, pz, ph]) => {
      const { tree, crown } = createAnimePalmTree(ph, 0x78350f, 0x15803d);
      tree.position.set(px, 0, pz);
      tree.rotation.y = Math.random() * Math.PI * 2;
      this.group.add(tree);
      this.palmCrowns.push({ crown, phase: Math.random() * Math.PI * 2 });
    });

    // Colorful Anime Beach Umbrellas & Surfboards along the Right Sideline!
    const umbrellaColors = [0xf43f5e, 0x0ea5e9, 0xfacc15, 0x10b981];
    [-7.5, 2.5, 9.5].forEach((uz, i) => {
      const u = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.7, 8), createCelMaterial({ color: 0xf8fafc, bands: 2 }));
      pole.position.y = 1.35;
      const top = new THREE.Mesh(
        new THREE.ConeGeometry(1.75, 0.7, 8),
        createCelMaterial({ color: umbrellaColors[i % umbrellaColors.length], bands: 2, rimStrength: 0.35 })
      );
      top.position.y = 2.65;
      addInvertedHullOutline(top, { color: 0x090d16, thickness: 0.02, distanceScale: 0 });
      u.add(pole, top);
      u.position.set(9.4, 0, uz);
      u.rotation.z = 0.14;
      this.group.add(u);
    });

    // Low Wooden Beach Perimeter Rope Posts
    const woodMat = createCelMaterial({ color: 0x92400e, bands: 2 });
    for (let z = -12; z <= 12; z += 4) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.0, 8), woodMat);
      post.position.set(8.2, 0.5, z);
      addInvertedHullOutline(post, { color: 0x090d16, thickness: 0.012, distanceScale: 0 });
      this.group.add(post);
    }

    // Golden Sunset Breeze Sparkles!
    const count = 110;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 28;
      pos[i * 3 + 1] = 0.8 + Math.random() * 9.5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 32;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.breezeParticles = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xfef08a,
        size: 0.11,
        transparent: true,
        opacity: 0.7,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.group.add(this.breezeParticles);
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
    this.crowd = createCrowdController(this.group, [0xf43f5e, 0x0ea5e9, 0xf59e0b, 0x1e293b], 0xfef08a);
    for (let z = -9; z <= 9; z += 2.3) {
      if (Math.random() < 0.3) continue;
      this.crowd.spawn(9.0 + (Math.random() - 0.5) * 0.6, 0, z, -Math.PI / 2, 0.2);
    }
    for (let x = -5; x <= 5; x += 2.5) {
      this.crowd.spawn(x, 0, -13.5, 0, 0.25);
    }
  }

  updateScoreboard3D(pScore, oScore, label = 'SUNSET BEACH 3v3', pSets = 0, oSets = 0) {
    this.sb.draw(pScore, oScore, label, pSets, oSets, '#facc15');
  }

  triggerNetWobble(impactPos = null) {
    this.net.trigger(impactPos);
  }

  triggerCrowdCheer(intensity = 1.0) {
    this.crowd.triggerCheer(intensity);
  }

  update(dt) {
    this.elapsed += dt;
    this.net.update(dt);
    this.crowd.update(dt, this.elapsed);

    this.palmCrowns.forEach((p) => {
      p.crown.rotation.z = Math.sin(this.elapsed * 1.8 + p.phase) * 0.08;
    });
    this.oceanWaves.forEach((w) => {
      w.mesh.position.x = w.baseX + Math.sin(this.elapsed * 1.5 + w.phase) * 0.75;
    });
    if (this.breezeParticles) {
      const posAttr = this.breezeParticles.geometry.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += dt * 0.45;
        arr[i + 1] += Math.sin(this.elapsed + i) * 0.004;
        if (arr[i] > 14) arr[i] = -14;
      }
      posAttr.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
