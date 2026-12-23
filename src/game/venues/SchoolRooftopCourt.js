import * as THREE from 'three';
import { COURT } from '../constants.js';
import { createCelMaterial, addInvertedHullOutline } from '../ToonShader.js';
import {
  addStandardCourtLines,
  buildSharedRippleNet,
  createChainLinkTexture,
  createCrowdController,
  createSharedScoreboardCanvas,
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

function createTwilightSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#1e3a8a');
  g.addColorStop(0.38, '#4f46e5');
  g.addColorStop(0.64, '#ec4899');
  g.addColorStop(0.84, '#fb923c');
  g.addColorStop(1.0, '#fde68a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 256);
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
    this.petals = null;

    this._buildTwilightSky();
    this._buildRooftopDeck();
    this.net = buildSharedRippleNet(this.group, { poleColor: 0x334155, padColor: 0xf43f5e, tapeColor: 0xffffff });
    this._buildRooftopFenceAndStructures();
    this._buildCitySkyline();
    this._buildScoreboard();
    this._buildSakuraPetals();
    this._buildSchoolmates();
  }

  _buildTwilightSky() {
    this.scene.background = new THREE.Color(0x312e81);
    this.scene.fog = new THREE.Fog(0x4c1d95, 42, 105);

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(85, 24, 16),
      new THREE.MeshBasicMaterial({ map: createTwilightSkyTexture(), side: THREE.BackSide, fog: false })
    );
    this.group.add(sky);

    const hemi = new THREE.HemisphereLight(0xfbcfe8, 0x312e81, 0.94);
    this.group.add(hemi);

    const sun = new THREE.DirectionalLight(0xffcf99, 2.1);
    sun.position.set(16, 13, -12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 48;
    sun.shadow.camera.left = -15;
    sun.shadow.camera.right = 15;
    sun.shadow.camera.top = 15;
    sun.shadow.camera.bottom = -15;
    sun.shadow.bias = -0.0005;
    this.group.add(sun);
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
    // Distant stylized cel-shaded city skyscrapers rising from below the school roof!
    const bColors = [0x1e1b4b, 0x312e81, 0x1e293b, 0x3b2454];
    const winMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2;
      const dist = 34 + (i % 4) * 7;
      const bx = Math.cos(ang) * dist;
      const bz = Math.sin(ang) * dist;
      const bw = 4.5 + (i % 3) * 2.4;
      const bh = 16 + ((i * 7) % 24);
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh, bw),
        createCelMaterial({ color: bColors[i % bColors.length], bands: 2, rimStrength: 0.25, rimColor: 0xfb923c })
      );
      b.position.set(bx, bh / 2 - 14, bz);
      this.group.add(b);

      // Glowing rooftop beacon / lit window band
      const band = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.1, 0.65, bw + 0.1), winMat);
      band.position.set(bx, bh - 17, bz);
      this.group.add(band);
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

  _buildSakuraPetals() {
    // 130 drifting anime cherry-blossom petals floating across the twilight sky!
    const count = 130;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 26;
      pos[i * 3 + 1] = 0.5 + Math.random() * 11;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 32;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.petals = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xf9a8d4,
        size: 0.14,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    this.group.add(this.petals);
  }

  _buildSchoolmates() {
    this.crowd = createCrowdController(this.group, [0x0f172a, 0x1e293b, 0x312e81], 0xfbcfe8);
    for (let z = -8; z <= 8; z += 2.8) {
      this.crowd.spawn(10.8, 0, z, -Math.PI / 2, 0.15);
    }
    for (let x = -4; x <= 6; x += 2.6) {
      this.crowd.spawn(x, 0, -15.2, 0, 0.2);
    }
  }

  updateScoreboard3D(pScore, oScore, label = 'ROOFTOP 3v3', pSets = 0, oSets = 0) {
    this.sb.draw(pScore, oScore, label, pSets, oSets, '#ec4899');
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

    if (this.petals) {
      const posAttr = this.petals.geometry.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += dt * 0.55;
        arr[i + 1] -= dt * 0.35;
        arr[i + 2] += Math.sin(this.elapsed * 1.4 + i) * 0.008;
        if (arr[i] > 13) arr[i] = -13;
        if (arr[i + 1] < 0.2) arr[i + 1] = 11.5;
      }
      posAttr.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
